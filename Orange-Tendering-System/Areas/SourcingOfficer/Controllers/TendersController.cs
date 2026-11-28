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
public class TendersController(
    ApplicationDbContext db,
    TenderWorkflowService workflow) : Controller
{
    [HttpGet]
    public async Task<IActionResult> Rounds(int id)
    {
        var tender = await db.Tenders
            .AsNoTracking()
            .Include(tender => tender.Rounds)
                .ThenInclude(round => round.Invitations)
                    .ThenInclude(invitation => invitation.Bids)
            .SingleOrDefaultAsync(tender => tender.Id == id);

        if (tender is null)
        {
            return NotFound();
        }

        var rounds = tender.Rounds.OrderBy(round => round.RoundNumber).ToList();
        var latestRound = rounds.LastOrDefault();

        string? nextRoundMessage = null;

        if (latestRound is null)
        {
            nextRoundMessage = "This tender has no rounds yet.";
        }
        else if (latestRound.RoundNumber >= TenderWorkflowService.MaxRounds)
        {
            nextRoundMessage = "Four bidding rounds is the maximum. No fifth round is permitted.";
        }
        else if (latestRound.Status != TenderRoundStatus.Closed)
        {
            nextRoundMessage = "Close bidding through the tender workflow before re-tendering. Further evaluation safeguards are checked by the shared service.";
        }

        var model = new TenderRoundsViewModel
        {
            TenderId = tender.Id,
            TenderTitle = tender.Title,
            CanStartNextRound = nextRoundMessage is null,
            NextRoundMessage = nextRoundMessage,
            Rounds = rounds.Select(round =>
            {
                var submittedBids = round.Invitations
                    .SelectMany(invitation => invitation.Bids)
                    .Where(bid => bid.Status == BidStatus.Submitted);

                int supplierCount = round.Invitations
                    .Where(invitation => invitation.Bids.Any(
                        bid => bid.Status == BidStatus.Submitted))
                    .Select(invitation => invitation.SupplierId)
                    .Distinct()
                    .Count();

                return new TenderRoundRowViewModel(
                    round.Id,
                    round.RoundNumber,
                    round.Status,
                    round.OpensAt,
                    round.Deadline,
                    round.Invitations.Count,
                    submittedBids.Count(),
                    supplierCount);
            }).ToList()
        };

        return View(model);
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> StartNextRound(int tenderId, string reason)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest("Supply a valid re-tender reason.");
        }

        try
        {
            await workflow.Retender(tenderId, reason, User);
        }
        catch (WorkflowException error)
        {
            return BadRequest(error.Message);
        }
        catch (DbUpdateException)
        {
            return Conflict("The round changed. Reload before trying again.");
        }

        TempData.Orange(OrangeFeedback.Popup(
            "New round started!",
            "Open it through the tender workflow with a fresh deadline; eligible suppliers are then invited automatically."));

        return RedirectToAction("Index", "Workflow", new { open = tenderId });
    }

    // Keep existing URLs working by redirecting them to the tender workflow.
    [HttpGet]
    public IActionResult Index()
    {
        return RedirectToAction("Index", "Workflow");
    }

    [HttpGet]
    public IActionResult Create(int id)
    {
        return RedirectToAction("Index", "Workflow");
    }

    [HttpGet]
    public IActionResult Details(int id)
    {
        return RedirectToAction("Details", "Workflow", new { id });
    }

    [HttpGet]
    public IActionResult Edit(int id)
    {
        return RedirectToAction("Details", "Workflow", new { id });
    }

    [HttpGet]
    public IActionResult Timeline(int id)
    {
        return RedirectToAction("Details", "Workflow", new { id });
    }

    [HttpGet]
    public IActionResult Committees(int id)
    {
        return RedirectToAction("Details", "Workflow", new { id });
    }

    [HttpGet]
    public async Task<IActionResult> SelectSuppliers(int id, string? category = null)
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
    public IActionResult Create(CreateOfficerTenderModel model)
    {
        return UseTenderPage();
    }

    [HttpPost, ValidateAntiForgeryToken]
    public IActionResult InviteSupplier(int roundId, int supplierId, string category)
    {
        return UseTenderPage();
    }

    private IActionResult UseTenderPage()
    {
        return Conflict(
            "This form has moved. Open the Tender page to continue the authorized workflow.");
    }
}