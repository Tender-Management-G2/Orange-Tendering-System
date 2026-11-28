using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Razor;
using Orange_Tendering_System.Areas.TopCommittee.Services;
using Orange_Tendering_System.Areas.TopCommittee.ViewModels;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;
using Orange_Tendering_System.Services;

namespace Orange_Tendering_System.Areas.TopCommittee.Controllers;

[Area("TopCommittee"), Authorize(Roles = TopExecutiveRoles.Allowed)]
public sealed class ReportsController(ApplicationDbContext db, UserManager<ApplicationUser> users,
    IWebHostEnvironment environment, IRazorViewEngine views, ReportAccessService reportAccess) : TopCommitteeControllerBase(db, users)
{
    public async Task<IActionResult> Index()
    {
        if (!await CanReadReports(HttpContext.RequestAborted)) return Forbid();
        return RedirectToAction("Index", "Statistics", new { area = "TopCommittee" });
    }

    [HttpGet]
    public IActionResult Review(int id) => RedirectToAction(nameof(SignedReportsController.Review), "SignedReports", new { id });

    [HttpGet]
    public IActionResult Pdf(int id, bool download = false) =>
        RedirectToAction(nameof(SignedReportsController.Pdf), "SignedReports", new { id, download });

    public async Task<IActionResult> ExportExcel()
    {
        if (!await CanReadReports(HttpContext.RequestAborted)) return Forbid();
        var page = new ReportingPage(await new TopCommitteeReportingService(Db).Read(), false);
        Response.Headers.CacheControl = "no-store";
        return File(ReportingWorkbook.Create(page), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"TopCommittee-Reports-{page.Data.GeneratedAt:yyyyMMdd-HHmm}.xlsx");
    }

    public async Task<IActionResult> ExportPdf(CancellationToken cancellationToken)
    {
        if (!await CanReadReports(cancellationToken)) return Forbid();
        var page = new ReportingPage(await new TopCommitteeReportingService(Db).Read(), false);
        Response.Headers.CacheControl = "no-store";
        try { return File(await ReportingExport.Pdf(this, views, page, environment.ContentRootPath, cancellationToken), "application/pdf", $"TopCommittee-Reports-{page.Data.GeneratedAt:yyyyMMdd-HHmm}.pdf"); }
        catch (InvalidOperationException exception) { return Problem(title: "PDF export unavailable", detail: exception.Message, statusCode: 503); }
    }

    private async Task<bool> CanReadReports(CancellationToken ct) =>
        await ActiveUser() is not null && await reportAccess.CanReadAsync("management", User, ct);
}

