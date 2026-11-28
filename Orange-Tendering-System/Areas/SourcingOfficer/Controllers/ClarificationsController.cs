using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Services;

namespace Orange_Tendering_System.Areas.SourcingOfficer.Controllers;

[Area("SourcingOfficer")]
[Authorize(Roles = SystemRoles.SourcingOfficer)]
public class ClarificationsController(ClarificationService clarifications) : Controller
{
    public IActionResult Index()
    {
        return RedirectToAction("Index", "Clarifications", new { area = "" });
    }

    public IActionResult Details(int id)
    {
        return RedirectToAction("Details", "Clarifications", new { area = "", id });
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Reply(int id, string message)
    {
        if (!ModelState.IsValid)
        {
            return NotFound();
        }

        string officerId = User.FindFirstValue(ClaimTypes.NameIdentifier)!;
        bool replySent = await clarifications.ReplyAsync(officerId, id, message);

        if (!replySent)
        {
            return NotFound();
        }

        TempData.Orange(OrangeFeedback.Toast(
            "Reply sent",
            "The other participant was notified.",
            OrangeVariant.Send));

        return RedirectToAction("Details", "Clarifications", new { area = "", id });
    }
}