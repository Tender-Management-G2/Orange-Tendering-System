using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Controllers;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;
using Orange_Tendering_System.Services;
using Orange_Tendering_System.ViewModels;

namespace Orange_Tendering_System.Areas.SourcingOfficer.Controllers;

[Area("SourcingOfficer")]
[Authorize(Roles = SystemRoles.SourcingOfficer)]
public class ReportsController(
    ApplicationDbContext db,
    TenderWorkflowService workflow) : ReportControllerBase(workflow)
{
    public override async Task<IActionResult> Index()
    {
        // Load the reports shown to the sourcing officer.
        var reports = await db.TenderReports
            .AsNoTracking()
            .Include(report => report.TenderRound)
                .ThenInclude(round => round.Tender)
            .Where(report => report.ReportType == ReportType.FullEvaluation ||
                report.ReportType == ReportType.OfficerComparison)
            .OrderByDescending(report => report.CreatedAt)
            .ToListAsync();

        // Audit logs store report IDs as text.
        var reportIds = reports.Select(report => report.Id.ToString()).ToList();

        var forwardedIds = await db.AuditLogs
            .AsNoTracking()
            .Where(log => log.Action == "ForwardEvaluationReportToManager" &&
                reportIds.Contains(log.EntityId))
            .Select(log => log.EntityId)
            .ToListAsync();

        var model = new OfficerReportsViewModel
        {
            Reports = reports,
            ForwardedReportIds = forwardedIds.Select(int.Parse).ToHashSet()
        };

        return View(model);
    }

    public async Task<IActionResult> Details(int id)
    {
        await Workflow.ReviewReport(id, User);
        return RedirectToAction(nameof(Review), new { id });
    }

    [HttpPost, ValidateAntiForgeryToken]
    public Task<IActionResult> SubmitToManager(int id)
    {
        return Forward(id);
    }

    [HttpPost]
    public Task<IActionResult> Forward(int id)
    {
        return Execute(id, async () =>
        {
            var report = await Workflow.ReviewReport(id, User);

            TenderWorkflowService.Require(
                report.IsCurrent,
                "Only the current finalized report can be forwarded.");

            int tenderId = report.Tender.Id;
            await Workflow.Forward(tenderId, User);
        });
    }

    public IActionResult Comparison(int? id)
    {
        return RedirectToAction("Index", "Workflow");
    }

    public IActionResult EvaluationResult(int? id)
    {
        return RedirectToAction("Index", "Workflow");
    }

    public IActionResult Returned(int? id)
    {
        return RedirectToAction("Index", "Workflow");
    }

    public IActionResult History(int? id)
    {
        return RedirectToAction("Index", "Workflow");
    }
}