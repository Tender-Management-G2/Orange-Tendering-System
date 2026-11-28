using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;
using Orange_Tendering_System.Services;
using Orange_Tendering_System.ViewModels;

namespace Orange_Tendering_System.Areas.SourcingOfficer.Controllers;

[Area("SourcingOfficer")]
[Authorize(Roles = SystemRoles.SourcingOfficer)]
public class DashboardController(ApplicationDbContext db) : Controller
{
    private static readonly TenderStatus[] InProgress =
    [
        TenderStatus.Bidding,
        TenderStatus.Evaluation,
        TenderStatus.OfficerReview,
        TenderStatus.ManagerReview,
        TenderStatus.TopCommitteeReview
    ];

    private static readonly TenderStatus[] EvaluationStages =
    [
        TenderStatus.Evaluation,
        TenderStatus.OfficerReview,
        TenderStatus.ManagerReview,
        TenderStatus.TopCommitteeReview
    ];

    public async Task<IActionResult> Index()
    {
        string officerId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;

        var officerName = await db.Users
            .AsNoTracking()
            .Where(user => user.Id == officerId)
            .Select(user => user.FullName)
            .SingleOrDefaultAsync();

        var handoffs = await LoadHandoffs();
        int actionItems = await CountActionItems(officerId, handoffs.Count);
        int invitedSuppliers = await CountInvitedSuppliers();
        var activeTenders = await LoadActiveTenders();
        var activities = await LoadRecentActivities(officerId);

        var statusCounts = await db.Tenders
            .AsNoTracking()
            .GroupBy(tender => tender.Status)
            .ToDictionaryAsync(group => group.Key, group => group.Count());

        var focusTender = activeTenders
            .OrderByDescending(tender => tender.CreatedAt)
            .Select(tender => tender.Summary)
            .FirstOrDefault();

        var now = DateTime.UtcNow;
        var activeTenderList = activeTenders
            .OrderBy(tender => tender.Summary.Deadline > now ? 0 : 1)
            .ThenBy(tender => tender.Summary.Deadline)
            .ThenByDescending(tender => tender.CreatedAt)
            .Take(3)
            .Select(tender => tender.Summary)
            .ToList();

        int evaluationCount = statusCounts.GetValueOrDefault(TenderStatus.Evaluation);
        int officerReviewCount = statusCounts.GetValueOrDefault(TenderStatus.OfficerReview);

        var model = new SourcingOfficerDashboardViewModel
        {
            DisplayName = officerName,
            ActionItems = actionItems,
            ActiveTenders = activeTenders.Count,
            InvitedSuppliers = invitedSuppliers,
            OngoingEvaluations = evaluationCount + officerReviewCount,
            Handoffs = handoffs,
            FocusTender = focusTender,
            ActiveTenderList = activeTenderList,
            StatusSlices =
            [
                new("bidding", statusCounts.GetValueOrDefault(TenderStatus.Bidding)),
                new("evaluation", EvaluationStages.Sum(stage => statusCounts.GetValueOrDefault(stage))),
                new("awarded", statusCounts.GetValueOrDefault(TenderStatus.Awarded)),
                new("retendering", activeTenders.Count(tender => tender.Summary.Retendering))
            ],
            Activities = activities
        };

        return View(model);
    }

    private async Task<int> CountActionItems(string officerId, int handoffCount)
    {
        int submittedRequests = await db.PurchaseRequests.CountAsync(request =>
            request.Status == PurchaseRequestStatus.Submitted);

        int tendersToReview = await db.Tenders.CountAsync(tender =>
            tender.Status == TenderStatus.OfficerReview);

        int openClarifications = await db.Clarifications.CountAsync(clarification =>
            clarification.ToUserId == officerId &&
            clarification.Status == ClarificationStatus.Open);

        return submittedRequests + tendersToReview + openClarifications + handoffCount;
    }

    private Task<int> CountInvitedSuppliers()
    {
        return db.TenderInvitations
            .AsNoTracking()
            .Where(invitation =>
                InProgress.Contains(invitation.TenderRound.Tender.Status) &&
                invitation.TenderRound.Status != TenderRoundStatus.Failed)
            .Select(invitation => invitation.SupplierId)
            .Distinct()
            .CountAsync();
    }

    private async Task<List<(OfficerTenderSummary Summary, DateTime CreatedAt)>> LoadActiveTenders()
    {
        var tenders = await db.Tenders
            .AsNoTracking()
            .Where(tender => InProgress.Contains(tender.Status) ||
                (tender.Status == TenderStatus.Draft &&
                 tender.Rounds.Any(round => round.Status == TenderRoundStatus.Failed)))
            .Select(tender => new
            {
                tender.Id,
                tender.Title,
                tender.Status,
                tender.CreatedAt,
                HasFailedRound = tender.Rounds.Any(round => round.Status == TenderRoundStatus.Failed),
                LatestRound = tender.Rounds
                    .OrderByDescending(round => round.RoundNumber)
                    .Select(round => new { round.RoundNumber, round.Deadline, round.Status })
                    .FirstOrDefault()
            })
            .ToListAsync();

        var results = new List<(OfficerTenderSummary Summary, DateTime CreatedAt)>();

        foreach (var tender in tenders)
        {
            var round = tender.LatestRound;
            bool isRetendering = tender.Status == TenderStatus.Draft && tender.HasFailedRound;

            var summary = new OfficerTenderSummary(
                tender.Id,
                tender.Title,
                tender.Status,
                round?.RoundNumber ?? 1,
                round?.Status == TenderRoundStatus.Open ? round.Deadline : null,
                isRetendering);

            results.Add((summary, tender.CreatedAt));
        }

        return results;
    }

    private Task<List<OfficerActivity>> LoadRecentActivities(string officerId)
    {
        return db.Notifications
            .AsNoTracking()
            .Where(notification => notification.UserId == officerId)
            .OrderByDescending(notification => notification.CreatedAt)
            .Take(3)
            .Select(notification => new OfficerActivity(
                notification.Title,
                notification.Message,
                notification.CreatedAt,
                notification.Link))
            .ToListAsync();
    }

    private async Task<List<OfficerHandoff>> LoadHandoffs()
    {
        var decisions = await db.Set<RoundDecision>()
            .AsNoTracking()
            .Where(decision =>
                decision.Kind == RoundDecisionKind.ProceedException &&
                (decision.Status == RoundDecisionStatus.Rejected ||
                 decision.Status == RoundDecisionStatus.Approved) &&
                decision.TenderRound.Status == TenderRoundStatus.Closed &&
                !decision.TenderRound.Tender.Rounds.Any(round =>
                    round.RoundNumber > decision.TenderRound.RoundNumber) &&
                !db.Set<EvaluationSession>().Any(session =>
                    session.TenderRoundId == decision.TenderRoundId))
            .Select(decision => new
            {
                decision.Status,
                decision.TenderRound.TenderId,
                decision.TenderRound.Tender.Title,
                decision.TenderRound.RoundNumber,
                decision.DecisionComment,
                decision.DecidedAt,
                decision.RequestedAt
            })
            .ToListAsync();

        var handoffs = decisions
            .Where(decision => decision.Status == RoundDecisionStatus.Approved ||
                decision.RoundNumber < TenderWorkflowService.MaxRounds)
            .Select(decision => new OfficerHandoff(
                decision.Status == RoundDecisionStatus.Rejected
                    ? OfficerHandoffKind.Retender
                    : OfficerHandoffKind.ProceedApproved,
                decision.TenderId,
                decision.Title,
                decision.DecisionComment,
                decision.RoundNumber,
                TenderWorkflowService.MaxRounds,
                decision.DecidedAt ?? decision.RequestedAt))
            .ToList();

        var notices = await db.FinalDecisionNotices
            .AsNoTracking()
            .Where(notice => notice.Status == FinalDecisionStatus.ForwardedToOfficer)
            .Select(notice => new
            {
                notice.TenderId,
                notice.Tender.Title,
                notice.ManagerComment,
                notice.ManagerAcknowledgedAt,
                notice.CreatedAt,
                RoundNumber = notice.Tender.Rounds.Max(round => (int?)round.RoundNumber) ?? 1
            })
            .ToListAsync();

        foreach (var notice in notices)
        {
            handoffs.Add(new OfficerHandoff(
                OfficerHandoffKind.FinalDecision,
                notice.TenderId,
                notice.Title,
                notice.ManagerComment,
                notice.RoundNumber,
                TenderWorkflowService.MaxRounds,
                notice.ManagerAcknowledgedAt ?? notice.CreatedAt));
        }

        return handoffs
            .OrderBy(handoff => handoff.Kind)
            .ThenByDescending(handoff => handoff.At)
            .ToList();
    }
}