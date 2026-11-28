using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Services;
using Orange_Tendering_System.ViewModels;

namespace Orange_Tendering_System.Controllers;

// Shared HTTP transport only. All concrete report controllers and views stay in their role Areas.
[AutoValidateAntiforgeryToken]
public abstract class ReportControllerBase(TenderWorkflowService workflow) : Controller
{
    protected TenderWorkflowService Workflow => workflow;
    public virtual Task<IActionResult> Index() => Task.FromResult<IActionResult>(RedirectToAction("Index", "Workflow"));
    public async Task<IActionResult> Review(int id) { PrivateResponse(); return View(await workflow.ReviewReport(id, User)); }
    private void PrivateResponse()
    {
        Response.Headers.CacheControl = "private, no-store, max-age=0";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers["X-Frame-Options"] = "SAMEORIGIN";
        Response.Headers["Content-Security-Policy"] = "frame-ancestors 'self'";
    }
    public async Task<IActionResult> Pdf(int id, bool download = false)
    {
        var copy = await workflow.ReportPdf(id, User, download); PrivateResponse();
        Response.Headers["X-Canonical-SHA256"] = copy.CanonicalHash;
        Response.Headers["X-Access-Copy-SHA256"] = copy.CopyHash;
        return download ? File(copy.Bytes, "application/pdf", copy.Name) : File(copy.Bytes, "application/pdf");
    }
    public async Task<IActionResult> Verify(int id) { PrivateResponse(); return Json(await workflow.VerifyReport(id, User)); }
    public async Task<IActionResult> Receipt(long id, bool manifest = false)
    { var receipt = await workflow.SignatureReceipt(id, User, manifest); PrivateResponse(); return File(receipt.Bytes, receipt.Type, receipt.Name); }
    [HttpPost] public Task<IActionResult> Return(int id, ReturnReportInput input) => Execute(id, () => workflow.RequestReportRevision(id, input, User));
    [HttpPost] public Task<IActionResult> ActivateRevision(int id, int revisionId) => Execute(id, () => workflow.AuthorizeBlockedRevision(revisionId, User));
    [HttpPost] public async Task<IActionResult> Resubmit(int id, int revisionId, string correction)
    {
        ValidateForm(); await workflow.ResubmitReportRevision(revisionId, correction, User);
        var report = await workflow.ReviewReport(id, User);
        var feedback = await OrangeWorkflowFeedback.For(this, workflow, report.Tender.Id);
        if (feedback is not null) TempData.Orange(feedback);
        else TempData["ReportMessage"] = "A new report version was generated from the recorded evaluation submissions.";
        return RedirectToAction(nameof(Review), new { id = report.Versions.First().Id });
    }
    // The signature drawn on the pad arrives as a PNG data URL. It is required, must be a real PNG and must not be huge.
    public static byte[] ReadSignature(string? dataUrl)
    {
        const string prefix = "data:image/png;base64,";
        TenderWorkflowService.Require(!string.IsNullOrWhiteSpace(dataUrl) && dataUrl!.StartsWith(prefix, StringComparison.Ordinal) && dataUrl.Length < 400_000, "Draw your signature in the box first.");
        byte[] png;
        try { png = Convert.FromBase64String(dataUrl![prefix.Length..]); } catch (FormatException) { throw new WorkflowException("Draw your signature in the box first."); }
        TenderWorkflowService.Require(png.Length > 200 && png[0] == 0x89 && png[1] == 0x50 && png[2] == 0x4E && png[3] == 0x47, "Draw your signature in the box first.");
        return png;
    }
    protected bool IsAjax => string.Equals(Request.Headers["X-Requested-With"], "XMLHttpRequest", StringComparison.OrdinalIgnoreCase);
    protected async Task<IActionResult> Execute(int id, Func<Task> action, string? successUrl = null)
    {
        ValidateForm(); await action();
        // Orange Motion feedback for what was committed; id is the report here, the catalog needs its tender.
        var feedback = await OrangeWorkflowFeedback.For(this, workflow, await workflow.TenderIdForReport(id) ?? 0);
        // Popup actions normally refresh the tender in place.
        if (IsAjax && successUrl is null) return Json(new { ok = true, feedback = feedback?.ToJsonElement() });
        if (feedback is not null) TempData.Orange(feedback);
        else TempData["ReportMessage"] = "The report lifecycle action was saved.";
        if (successUrl is not null)
            return IsAjax ? Json(new { ok = true, redirect = successUrl }) : LocalRedirect(successUrl);
        return RedirectToAction(nameof(Review), new { id });
    }
    private void ValidateForm()
    { if (!ModelState.IsValid) throw new WorkflowException(string.Join(" ", ModelState.Values.SelectMany(x => x.Errors).Select(x => x.ErrorMessage))); }
    public override void OnActionExecuted(ActionExecutedContext context)
    {
        if (context.Exception is WorkflowException or DbUpdateException)
        {
            if (IsAjax) { context.ExceptionHandled = true; context.Result = new JsonResult(new { error = context.Exception is WorkflowException we ? we.Message : "A concurrent or duplicate operation was rejected. Reopen the report." }) { StatusCode = 400 }; base.OnActionExecuted(context); return; }
            ViewData.Model = context.Exception is WorkflowException e ? e.Message : "A concurrent or duplicate operation was rejected. Reopen the current report.";
            context.ExceptionHandled = true; context.Result = new ViewResult { ViewName = "WorkflowError", ViewData = ViewData, TempData = TempData, StatusCode = 400 };
        }
        base.OnActionExecuted(context);
    }
}
