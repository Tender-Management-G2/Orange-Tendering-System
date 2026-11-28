// Owner: Saja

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
public class BidsController(
    ApplicationDbContext db,
    TenderWorkflowService workflow) : Controller
{
    public async Task<IActionResult> Index(int? id)
    {
        // This page uses the tender ID to filter submitted offers.
        var offers = await SubmittedBids(id)
            .Include(bid => bid.TenderInvitation)
                .ThenInclude(invitation => invitation.Supplier)
            .Include(bid => bid.TenderInvitation)
                .ThenInclude(invitation => invitation.TenderRound)
                .ThenInclude(round => round.Tender)
            .OrderByDescending(bid => bid.SubmittedAt)
            .ToListAsync();

        return View(new SourcingOfficerBidsViewModel
        {
            Offers = offers,
            Rounds = await LoadRoundSummaries(id)
        });
    }

    public async Task<IActionResult> Details(int id)
    {
        var bid = await db.Bids.AsNoTracking()
            .Include(bid => bid.TenderInvitation)
                .ThenInclude(invitation => invitation.Supplier)
            .Include(bid => bid.TenderInvitation.TenderRound)
                .ThenInclude(round => round.Tender)
            .Include(bid => bid.Items)
                .ThenInclude(item => item.TenderItem)
            .Include(bid => bid.Documents)
            .SingleOrDefaultAsync(bid => bid.Id == id);

        if (bid is null)
        {
            return NotFound();
        }

        return View(bid);
    }

    // Open the compliance form for one submitted offer.
    public async Task<IActionResult> Compliance(int id)
    {
        var bid = await SubmittedBids()
            .Include(bid => bid.TenderInvitation)
                .ThenInclude(invitation => invitation.Supplier)
            .Include(bid => bid.TenderInvitation)
                .ThenInclude(invitation => invitation.TenderRound)
                .ThenInclude(round => round.Tender)
            .Include(bid => bid.Documents)
            .SingleOrDefaultAsync(bid => bid.Id == id);

        if (bid is null)
        {
            return NotFound();
        }

        return View(bid);
    }

    // Save the officer's compliance decision.
    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Compliance(
        int id, ComplianceStatus status, string? notes, string? missingRequirements)
    {
        int? tenderId = await SubmittedBids()
            .Where(bid => bid.Id == id)
            .Select(bid => (int?)bid.TenderInvitation.TenderRound.TenderId)
            .SingleOrDefaultAsync();

        if (tenderId is null)
        {
            return NotFound();
        }

        string reviewNotes = GetReviewNotes(status, notes, missingRequirements);
        string missing = missingRequirements?.Trim() ?? "";

        try
        {
            await workflow.Compliance(tenderId.Value, id, status, reviewNotes, missing, User);
        }
        catch (WorkflowException error)
        {
            ModelState.AddModelError("", error.Message);

            var result = await Compliance(id);
            if (result is ViewResult { Model: Bid bid })
            {
                bid.ComplianceStatus = status;
                bid.ComplianceNotes = notes;
                bid.MissingRequirements = missingRequirements;
            }

            return result;
        }

        TempData.Orange(OrangeFeedback.Toast(
            "Compliance recorded", $"The offer is marked {status}."));

        return RedirectToAction(nameof(Index), new { id = tenderId.Value });
    }

    public async Task<IActionResult> Forwarding()
    {
        return View(new SourcingOfficerBidsViewModel
        {
            Rounds = await LoadRoundSummaries()
        });
    }

    public async Task<IActionResult> ForwardToCommittee(int id)
    {
        int? tenderId = await db.TenderRounds
            .Where(round => round.Id == id)
            .Select(round => (int?)round.TenderId)
            .SingleOrDefaultAsync();

        if (tenderId is null)
        {
            return NotFound();
        }

        return RedirectToAction("Details", "Workflow", new { id = tenderId.Value });
    }

    [HttpPost, ValidateAntiForgeryToken]
    public IActionResult ForwardToCommittee(OfficerReportActionModel model)
    {
        return StatusCode(StatusCodes.Status409Conflict,
            "Continue from the Tender page. Closing bidding, screening offers and scheduling the committee use the same authorized workflow.");
    }

    public IActionResult History(int? id)
    {
        return RedirectToAction("Index", "Workflow");
    }

    private IQueryable<Bid> SubmittedBids(int? tenderId = null)
    {
        var bids = db.Bids.AsNoTracking()
            .Where(bid => bid.Status == BidStatus.Submitted);

        if (tenderId.HasValue)
        {
            bids = bids.Where(bid => bid.TenderInvitation.TenderRound.TenderId == tenderId);
        }

        return bids;
    }

    private static string GetReviewNotes(
        ComplianceStatus status, string? notes, string? missingRequirements)
    {
        if (!string.IsNullOrWhiteSpace(notes))
        {
            return notes.Trim();
        }

        if (status == ComplianceStatus.Compliant)
        {
            return "Mandatory requirements reviewed; previous missing requirements resolved.";
        }

        return missingRequirements ?? "";
    }

    private async Task<List<OfferRoundSummaryViewModel>> LoadRoundSummaries(
        int? tenderId = null)
    {
        var roundIds = await SubmittedBids(tenderId)
            .Select(bid => bid.TenderInvitation.TenderRoundId)
            .Distinct()
            .ToListAsync();

        var rounds = await db.TenderRounds.AsNoTracking()
            .Where(round => roundIds.Contains(round.Id))
            .Select(round => new
            {
                round.Id,
                round.TenderId,
                round.RoundNumber,
                TenderTitle = round.Tender.Title,
                round.Status
            })
            .ToListAsync();

        var compliantSupplierCounts = await SubmittedBids()
            .Where(bid => roundIds.Contains(bid.TenderInvitation.TenderRoundId)
                && bid.ComplianceStatus == ComplianceStatus.Compliant)
            .GroupBy(bid => bid.TenderInvitation.TenderRoundId)
            .Select(group => new
            {
                RoundId = group.Key,
                Count = group.Select(bid => bid.TenderInvitation.SupplierId)
                    .Distinct().Count()
            })
            .ToDictionaryAsync(item => item.RoundId, item => item.Count);

        var tenderIds = rounds.Select(round => round.TenderId).Distinct().ToList();

        var committeeMemberCounts = await db.CommitteeMembers.AsNoTracking()
            .Where(member => tenderIds.Contains(member.TenderId)
                && member.CommitteeType == CommitteeType.Evaluation)
            .GroupBy(member => member.TenderId)
            .Select(group => new { TenderId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.TenderId, item => item.Count);

        var summaries = new List<OfferRoundSummaryViewModel>();

        foreach (var round in rounds)
        {
            int failedAttempts = await CountFailedAttempts(round.TenderId, round.RoundNumber);
            int minimumSuppliers = failedAttempts >= 2 ? 2 : 3;

            summaries.Add(new OfferRoundSummaryViewModel(
                round.Id,
                round.TenderId,
                round.RoundNumber,
                round.TenderTitle,
                round.Status,
                compliantSupplierCounts.GetValueOrDefault(round.Id),
                committeeMemberCounts.GetValueOrDefault(round.TenderId),
                minimumSuppliers,
                failedAttempts));
        }

        return summaries;
    }

    private async Task<int> CountFailedAttempts(int tenderId, int beforeRoundNumber)
    {
        var previousRounds = await db.TenderRounds.AsNoTracking()
            .Where(round => round.TenderId == tenderId
                && round.RoundNumber < beforeRoundNumber
                && round.Status == TenderRoundStatus.Failed)
            .Include(round => round.Invitations)
                .ThenInclude(invitation => invitation.Bids)
            .ToListAsync();

        int failedAttempts = 0;

        foreach (var round in previousRounds)
        {
            if (round.Invitations.Count == 0)
            {
                continue;
            }

            int suppliersWithOffers = round.Invitations
                .Where(invitation => invitation.Bids.Any(bid => bid.Status == BidStatus.Submitted))
                .Select(invitation => invitation.SupplierId)
                .Distinct()
                .Count();

            if (suppliersWithOffers < 3)
            {
                failedAttempts++;
            }
        }

        return failedAttempts;
    }
}