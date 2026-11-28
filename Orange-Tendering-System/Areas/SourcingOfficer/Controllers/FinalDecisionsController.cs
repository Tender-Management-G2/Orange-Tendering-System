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
[AutoValidateAntiforgeryToken]
public sealed class FinalDecisionsController(
    TenderWorkflowService workflow,
    FinalDecisionService decisions,
    ApplicationDbContext db) : Controller
{
    [HttpPost]
    public async Task<IActionResult> Notify(int id)
    {
        try
        {
            // الخدمة هي اللي بتبلّغ الموردين بالنتيجة.
            await decisions.NotifySuppliers(id, User);
        }
        catch (WorkflowException error)
        {
            if (IsAjaxRequest)
            {
                return BadRequest(new { error = error.Message });
            }

            TempData["FlashError"] = error.Message;
            return RedirectToAction(nameof(Index));
        }

        var message = OrangeFeedback.Popup(
            "Suppliers notified!",
            "Every participating supplier was told the outcome.",
            OrangeVariant.Send);

        if (IsAjaxRequest)
        {
            return Json(new { ok = true, feedback = message.ToJsonElement() });
        }

        TempData.Orange(message);
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Retry(int id)
    {
        try
        {
            await decisions.RetryEmails(id, User);

            TempData.Orange(OrangeFeedback.Toast(
                "Deliveries retried",
                "Failed e-mails were sent again.",
                OrangeVariant.Send));
        }
        catch (WorkflowException error)
        {
            TempData["FlashError"] = error.Message;
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpGet]
    public async Task<IActionResult> Retender(int id)
    {
        try
        {
            var plan = await workflow.RetenderPlan(id, User);
            return View(plan);
        }
        catch (WorkflowException error)
        {
            TempData["FlashError"] = error.Message;
            return RedirectToAction(nameof(Index));
        }
    }

    [HttpPost]
    public async Task<IActionResult> Retender(int id, RetenderInput input)
    {
        if (!ModelState.IsValid)
        {
            return await ShowRetenderFormWithErrors(id, input);
        }

        try
        {
            await workflow.PublishRetender(id, input, User);
        }
        catch (WorkflowException error)
        {
            ModelState.AddModelError("", error.Message);
            return await ShowRetenderFormWithErrors(id, input);
        }

        var message = OrangeFeedback.Popup(
            "New round published",
            "Previous and newly invited suppliers were notified. They must submit new offers.",
            OrangeVariant.Send);

        if (IsAjaxRequest)
        {
            return Json(new { ok = true, feedback = message.ToJsonElement() });
        }

        TempData.Orange(message);
        return RedirectToAction("Index", "Workflow", new { open = id });
    }

    public async Task<IActionResult> Index()
    {
        List<FinalDecisionNotice> items;

        try
        {
            items = await workflow.FinalDecisions(User);
        }
        catch (WorkflowException error)
        {
            items = [];
            TempData["FlashError"] = error.Message;
        }

        ViewBag.Suppliers = await db.Suppliers
            .AsNoTracking()
            .ToDictionaryAsync(supplier => supplier.Id, supplier => supplier.CompanyName);

        ViewBag.Emails = await db.Users
            .AsNoTracking()
            .Where(user => user.SupplierId != null)
            .ToDictionaryAsync(user => user.Id, user => user.Email);

        var tenderIds = items.Select(item => item.TenderId).Distinct().ToList();

        ViewBag.Rounds = await db.TenderRounds
            .AsNoTracking()
            .Where(round => tenderIds.Contains(round.TenderId))
            .GroupBy(round => round.TenderId)
            .Select(group => new
            {
                TenderId = group.Key,
                LastRoundNumber = group.Max(round => round.RoundNumber)
            })
            .ToDictionaryAsync(round => round.TenderId, round => round.LastRoundNumber);

        return View(items);
    }

    private bool IsAjaxRequest => string.Equals(
        Request.Headers["X-Requested-With"],
        "XMLHttpRequest",
        StringComparison.OrdinalIgnoreCase);

    private async Task<IActionResult> ShowRetenderFormWithErrors(
        int id, RetenderInput input)
    {
        if (IsAjaxRequest)
        {
            string message = ModelState.Values
                .SelectMany(field => field.Errors)
                .Select(error => error.ErrorMessage)
                .FirstOrDefault() ?? "Check the form.";

            return BadRequest(new { error = message });
        }

        var plan = await workflow.RetenderPlan(id, User);
        plan.Title = input.Title ?? "";
        plan.Description = input.Description ?? "";

        if (input.Deadline != default)
        {
            plan.Deadline = input.Deadline.UtcDateTime;
        }

        ViewBag.Selected = input.SupplierIds ?? [];
        return View(nameof(Retender), plan);
    }
}