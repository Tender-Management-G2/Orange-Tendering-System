
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;
using Orange_Tendering_System.Services;
using Orange_Tendering_System.ViewModels;
using System.Security.Claims;

namespace Orange_Tendering_System.Areas.SourcingManager.Controllers
{
    [Area("SourcingManager")]
    [Authorize(Roles = SystemRoles.SourcingManager)]
    public class ManagerDashboardController : Controller
    {
        private readonly ApplicationDbContext _context;

        public ManagerDashboardController(ApplicationDbContext context)
        {
            _context = context;
        }

        // Sourcing Manager Dashboard
        // Owner: Haya
        // Trello: https://trello.com/c/ZkMN8s14

        [HttpGet]
        public async Task<IActionResult> Index()
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);

            if (string.IsNullOrEmpty(userId))
            {
                return Challenge();
            }

            // Match the reports list, which starts with reports submitted for review.
            var reportCounts = await SourcingManagerReportQueries.ForReviewList(_context, userId)
                .GroupBy(r => r.Status)
                .Select(g => new
                {
                    Status = g.Key,
                    Count = g.Count()
                })
                .AsNoTracking()
                .ToListAsync();

            int CountReports(ReportStatus status)
            {
                return reportCounts
                    .Where(r => r.Status == status)
                    .Sum(r => r.Count);
            }

            var pending = CountReports(ReportStatus.Submitted);
            var approved = CountReports(ReportStatus.Accepted);
            var rejected = CountReports(ReportStatus.Rejected);
            var returned = CountReports(ReportStatus.Returned);

            var ongoing = await InternalDashboardService.FindOngoingTenderAsync(
                _context.Tenders.AsNoTracking().Where(t => t.CommitteeMembers.Any(member =>
                    member.UserId == userId && member.CommitteeType == CommitteeType.Evaluation &&
                    member.Responsibility == CommitteeResponsibility.SourcingManager)));

            // Decisions made by the current manager
            var recentDecisions = await _context.TenderReports
                .Where(r =>
                    r.ReportType == ReportType.FullEvaluation &&
                    r.ReviewedByUserId == userId &&
                    r.ReviewedAt != null)
                .OrderByDescending(r => r.ReviewedAt)
                .ThenByDescending(r => r.Id)
                .Take(5)
                .Select(r => new { r.Id, r.Status, r.TenderRound.Tender.Title, r.ReviewedAt })
                .ToListAsync();

            var activities = recentDecisions
                .Select(r => new DashboardActivity(
                    $"Report #{r.Id} - {r.Status}",
                    r.Title,
                    r.ReviewedAt?.ToLocalTime()
                        .ToString("yyyy-MM-dd HH:mm") ?? "—"
                ))
                .ToList();

            var model = new WorkspaceDashboardViewModel
            {
                DataConnected = true,

                DisplayName = User.Identity?.Name
                    ?? "Sourcing Manager",

                Metrics = new Dictionary<string, int>
                {
                    ["pending-reviews"] = pending,
                    ["approved-reports"] = approved,
                    ["rejected-reports"] = rejected,
                    ["returned-reports"] = returned,
                    ["reports-total"] = reportCounts.Sum(r => r.Count)
                },

                OngoingTender = ongoing == null ? null : InternalDashboardService.DescribeTender(ongoing),
                CurrentWorkflowStage = ongoing == null ? null : InternalDashboardService.Stage(ongoing.Status),

                Activities = activities,

                Statuses = new List<DashboardStatus>
                {
                    new("Pending Review", pending, "#ff8a00"),
                    new("Approved", approved, "#00bf81"),
                    new("Rejected", rejected, "#ef4444"),
                    new("Returned", returned, "#098fff")
                }
            };

            return View(model);
        }
    }
}
