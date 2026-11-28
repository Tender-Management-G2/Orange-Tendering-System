using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Orange_Tendering_System.Controllers;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Services;
using Orange_Tendering_System.ViewModels;

namespace Orange_Tendering_System.Areas.EvaluationCommittee.Controllers;

[Area("EvaluationCommittee")]
[Authorize(Roles = SystemRoles.EvaluationCommittee + "," + SystemRoles.SourcingManager)]
public class WorkflowController(
    TenderWorkflowService workflow,
    ProtectedDocumentStore documents) : WorkflowControllerBase(workflow, documents)
{
    [HttpPost]
    public Task<IActionResult> Propose(int id, decimal? financial, decimal? technical)
    {
        return Execute(id, () =>
        {
            TenderWorkflowService.Require(
                financial.HasValue && technical.HasValue,
                "Both weight percentages must be supplied.");

            return Workflow.Propose(id, financial.Value, technical.Value, User);
        });
    }

    [HttpGet]
    public async Task<IActionResult> Meeting(int id)
    {
        try
        {
            Response.Headers.CacheControl = "no-store";

            var workspace = await Workflow.EvaluationWorkspace(id, User);
            return View(workspace);
        }
        catch (WorkflowException error)
        {
            ViewData.Model = error.Message;
            return View("WorkflowError");
        }
    }

    [HttpPost]
    public async Task<IActionResult> SubmitEvaluation(
        int id, List<ScoreInput> scores, string? signatureImage)
    {
        var result = await Execute(id, () =>
        {
            // حوّل التوقيع المرسل من المتصفح إلى بيانات صورة.
            byte[] signature = ReportControllerBase.ReadSignature(signatureImage);

            // ابعت الدرجات والتوقيع مع بعض لخدمة التقييم.
            return Workflow.SubmitEvaluation(id, scores, User, signature);
        });

        if (IsAjax)
        {
            return result;
        }

        if (result is ViewResult { ViewData.Model: string error })
        {
            TempData["WorkflowMessage"] = "Not submitted: " + error;
        }

        return RedirectToAction(nameof(Meeting), new { id });
    }

    [HttpPost]
    public Task<IActionResult> GenerateReport(int id, string justification)
    {
        return Execute(id, () => Workflow.GenerateReport(id, justification, User));
    }

    [HttpPost]
    public Task<IActionResult> FinalizeReport(
        int id,
        string comment = "",
        string? documentHash = null,
        bool confirmed = false)
    {
        return Execute(id, () =>
            Workflow.FinalizeReport(id, comment, User, documentHash, confirmed));
    }
}