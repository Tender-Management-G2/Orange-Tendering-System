using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Services;

namespace Orange_Tendering_System.Controllers;

[AutoValidateAntiforgeryToken]
public abstract class WorkflowControllerBase(
    TenderWorkflowService workflow,
    ProtectedDocumentStore documents) : Controller
{
    private const string RecordChangedMessage =
        "The record changed or a duplicate operation was rejected. Reload and check its current state.";

    protected TenderWorkflowService Workflow => workflow;
    protected ProtectedDocumentStore Documents => documents;
    protected OrangeFeedback? ActionFeedback { get; set; }

    protected bool IsAjax => string.Equals(
        Request.Headers["X-Requested-With"],
        "XMLHttpRequest",
        StringComparison.OrdinalIgnoreCase);

    protected async Task<IActionResult> Execute(int id, Func<Task> action)
    {
        try
        {
            if (!ModelState.IsValid)
            {
                var errors = ModelState.Values
                    .SelectMany(field => field.Errors)
                    .Select(error => string.IsNullOrEmpty(error.ErrorMessage)
                        ? "Invalid form value."
                        : error.ErrorMessage);

                return WorkflowFailure(string.Join(" ", errors));
            }

            await action();

            var feedback = ActionFeedback
                ?? await OrangeWorkflowFeedback.For(this, workflow, id);

            if (IsAjax)
            {
                return Json(new { ok = true, feedback = feedback?.ToJsonElement() });
            }

            if (feedback is not null)
            {
                TempData.Orange(feedback);
            }
            else
            {
                TempData["WorkflowMessage"] = "The operation was saved successfully.";
            }

            return RedirectToAction(nameof(Details), new { id });
        }
        catch (WorkflowException error)
        {
            return WorkflowFailure(error.Message);
        }
        catch (DbUpdateException)
        {
            return WorkflowFailure(RecordChangedMessage);
        }
    }

    public virtual async Task<IActionResult> Index()
    {
        var tenders = await workflow.List(User);
        return View(tenders);
    }

    public virtual async Task<IActionResult> Details(int id)
    {
        var model = await workflow.Details(id, User);

        if (!IsAjax)
        {
            return RedirectToAction(nameof(Index), new { open = id });
        }

        if (!model.IsSupplier)
        {
            var audit = Service<AuditLogService>();
            int? round = model.Tender.Rounds
                .Select(item => (int?)item.RoundNumber)
                .Max();

            await audit.RecordViewAsync(
                model.UserId, "Tender", id.ToString(), new { Round = round });
        }

        Response.Headers.CacheControl = "no-store";
        return PartialView("~/Views/Shared/_WorkflowPopup.cshtml", model);
    }

    [HttpGet]
    public async Task<IActionResult> Passport(int id)
    {
        var model = await workflow.Details(id, User);

        if (model.IsSupplier)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "no-store";

        var passport = Service<TenderPassportService>();
        var trail = await passport.TrailAsync(model);

        return PartialView("~/Views/Shared/_TenderPassportTrail.cshtml", trail);
    }

    [HttpGet]
    public async Task<IActionResult> AiAnalysisPdf(int id)
    {
        var model = await workflow.Details(id, User);
        var session = model.Session;

        if (session is null)
        {
            return NotFound();
        }

        var analysis = model.Analyses
            .FirstOrDefault(item => item.Id == session.AiAnalysisId);

        if (analysis is null)
        {
            return NotFound();
        }

        var pdf = Services.Reports.AiAnalysisPdf.Build(
            analysis, model.Tender.Title, model.Tender.Id, session);

        var watermarks = Service<DocumentWatermarkService>();
        var audit = Service<AuditLogService>();

        var stamp = new WatermarkStamp(
            await watermarks.IdentityAsync(model.UserId),
            audit.UtcNow,
            TenderPassportService.Reference(model.Tender.Id),
            $"AI analysis #{analysis.Id}",
            "Downloaded");

        var copy = watermarks.Apply(pdf, stamp);

        await audit.RecordAsync(
            model.UserId, AuditLogService.AiAnalysisPdfDownloaded,
            "Tender", id.ToString(),
            new { AiAnalysisId = analysis.Id, Scope = "Bid", Watermarked = copy.Applied });

        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.CacheControl = "no-store";

        return File(copy.Bytes, "application/pdf", $"AI-analysis-T-{model.Tender.Id:0000}.pdf");
    }

    public async Task<IActionResult> Download(int id)
    {
        var (document, tender) = await workflow.AuthorizedDocument(id, User);
        var path = documents.Resolve(document);

        if (!System.IO.File.Exists(path))
        {
            return NotFound();
        }

        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.CacheControl = "no-store";

        var actor = await workflow.Actor(User);
        var audit = Service<AuditLogService>();

        string scope = document.BidId != null ? "Bid"
            : document.TenderReportId != null ? "Report"
            : "Tender";

        bool isPdf = string.Equals(
            Path.GetExtension(document.FileName), ".pdf",
            StringComparison.OrdinalIgnoreCase)
            || document.ContentType == "application/pdf";

        if (isPdf)
        {
            var watermarks = Service<DocumentWatermarkService>();
            var bytes = await System.IO.File.ReadAllBytesAsync(path);

            var stamp = new WatermarkStamp(
                await watermarks.IdentityAsync(actor.Id),
                audit.UtcNow,
                TenderPassportService.Reference(tender.Id),
                $"Document #{document.Id}",
                "Downloaded");

            var copy = watermarks.Apply(bytes, stamp);

            await audit.RecordAsync(
                actor.Id, AuditLogService.DocumentDownloaded,
                "Tender", tender.Id.ToString(),
                new { DocumentId = document.Id, document.FileName, Scope = scope, Watermarked = copy.Applied });

            string contentType = copy.Applied ? "application/pdf" : "application/octet-stream";
            return File(copy.Bytes, contentType, document.FileName);
        }

        await audit.RecordAsync(
            actor.Id, AuditLogService.DocumentDownloaded,
            "Tender", tender.Id.ToString(),
            new { DocumentId = document.Id, document.FileName, Scope = scope, Watermarked = false });

        return PhysicalFile(path, "application/octet-stream", document.FileName);
    }

    public override void OnActionExecuted(ActionExecutedContext context)
    {
        if (context.Exception is WorkflowException or DbUpdateException)
        {
            string message = context.Exception is WorkflowException error
                ? error.Message
                : RecordChangedMessage;

            context.ExceptionHandled = true;

            if (IsAjax)
            {
                context.Result = new JsonResult(new { error = message }) { StatusCode = 400 };
            }
            else
            {
                context.Result = WorkflowErrorView(message);
            }
        }

        base.OnActionExecuted(context);
    }

    private IActionResult WorkflowFailure(string message)
    {
        if (IsAjax)
        {
            return BadRequest(new { error = message });
        }

        return WorkflowErrorView(message);
    }

    private ViewResult WorkflowErrorView(string message)
    {
        ViewData.Model = message;

        return new ViewResult
        {
            ViewName = "WorkflowError",
            ViewData = ViewData,
            TempData = TempData,
            StatusCode = 400
        };
    }

    private T Service<T>() where T : notnull
    {
        return HttpContext.RequestServices.GetRequiredService<T>();
    }
}