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
public class WorkflowController(
    TenderWorkflowService workflow,
    ProtectedDocumentStore documents,
    OllamaBidAnalysisService ai,
    EvaluationSchedulingService scheduling,
    ApplicationDbContext db)
    : WorkflowControllerBase(workflow, documents)
{
    // Open the tender form on the list page.
    [HttpGet]
    public IActionResult Create(int? id)
    {
        int? requestId = id > 0 ? id : null;
        int? openEmptyForm = requestId.HasValue ? null : 1;

        return RedirectToAction(nameof(Index), new
        {
            request = requestId,
            @new = openEmptyForm
        });
    }

    // Receive the completed tender form.
    [HttpPost]
    public async Task<IActionResult> Create(RequirementsInput input)
    {
        bool isAjax = string.Equals(
            Request.Headers["X-Requested-With"],
            "XMLHttpRequest",
            StringComparison.OrdinalIgnoreCase);

        bool isArabic = UiLanguage.IsArabic(HttpContext);

        if (!ModelState.IsValid)
        {
            if (isAjax)
            {
                return InvalidTenderFields(isArabic);
            }

            int? requestId = input.PurchaseRequestId > 0
                ? input.PurchaseRequestId
                : null;

            return RedirectToAction(nameof(Index), new { request = requestId });
        }

        try
        {
            // The service creates the tender and returns its ID.
            int tenderId = await Workflow.Create(input, User);

            var feedback = OrangeFeedback.Popup(
                isArabic ? "تم إنشاء المناقصة" : "Tender created",
                $"T-{tenderId:0000}",
                OrangeVariant.Save);

            if (isAjax)
            {
                return Json(new
                {
                    ok = true,
                    id = tenderId,
                    feedback = feedback.ToJsonElement()
                });
            }

            TempData.Orange(feedback);

            return RedirectToAction(nameof(Index), new
            {
                created = tenderId,
                open = tenderId
            });
        }
        catch (TenderCreationFieldException error) when (isAjax)
        {
            string message = isArabic ? error.ArabicMessage : error.Message;

            var fields = new Dictionary<string, string[]>
            {
                [error.Field] = [message]
            };

            return BadRequest(new { fields });
        }
        catch (WorkflowException error) when (isAjax)
        {
            return BadRequest(new { errors = new[] { error.Message } });
        }
    }

    // Tender preparation and weights.

    [HttpPost]
    public Task<IActionResult> RequestWeights(int id)
    {
        return Execute(id, () => Workflow.RequestWeights(id, User));
    }

    [HttpPost]
    public Task<IActionResult> ApproveWeights(int id, List<TechnicalCriterionInput> criteria)
    {
        return Execute(id, () =>
        {
            if (!ModelState.IsValid)
            {
                throw new WorkflowException("Enter a valid weight for each technical criterion.");
            }

            return Workflow.ApproveWeights(id, User, criteria);
        });
    }

    [HttpPost]
    public Task<IActionResult> ReturnWeights(int id, int[] memberIds, string note)
    {
        return Execute(id, () => Workflow.ReturnWeights(id, memberIds, note, User));
    }

    [HttpPost]
    public Task<IActionResult> SubmitPreTender(int id, string? note)
    {
        return Execute(id, () => Workflow.SubmitPreTender(id, note, User));
    }

    // Bidding rounds and supplier invitations.

    [HttpPost]
    public Task<IActionResult> OpenBidding(int id, DateTimeOffset deadline)
    {
        return Execute(id, () => Workflow.OpenBidding(id, deadline, User));
    }

    [HttpPost]
    public Task<IActionResult> SetMissingDeadline(int id, DateTimeOffset deadline)
    {
        return Execute(id, () => Workflow.SetMissingBiddingDeadline(id, deadline, User));
    }

    [HttpPost]
    public Task<IActionResult> Invite(int id, int supplierId)
    {
        return Execute(id, () => Workflow.Invite(id, supplierId, User));
    }

    [HttpPost]
    public Task<IActionResult> InviteAll(int id, int[]? supplierIds)
    {
        return Execute(id, async () =>
        {
            var round = await db.TenderRounds.AsNoTracking()
                .Where(round => round.TenderId == id)
                .OrderByDescending(round => round.RoundNumber)
                .FirstOrDefaultAsync();

            TenderWorkflowService.Require(round != null, "Tender round not found.");

            var invitedIds = await db.TenderInvitations.AsNoTracking()
                .Where(invitation => invitation.TenderRoundId == round!.Id)
                .Select(invitation => invitation.SupplierId)
                .ToListAsync();

            var selectedIds = supplierIds is { Length: > 0 }
                ? supplierIds.ToHashSet()
                : null;

            var suppliersToInvite = await db.Suppliers.AsNoTracking()
                .Where(supplier => supplier.Status == SupplierStatus.Approved
                    && db.Users.Any(user => user.SupplierId == supplier.Id
                        && user.IsActive && user.EmailConfirmed)
                    && !invitedIds.Contains(supplier.Id)
                    && (selectedIds == null || selectedIds.Contains(supplier.Id)))
                .OrderBy(supplier => supplier.CompanyName)
                .Select(supplier => supplier.Id)
                .ToListAsync();

            string emptyMessage = selectedIds == null
                ? "Every approved supplier has already been invited."
                : "Choose at least one supplier that is not invited yet.";

            TenderWorkflowService.Require(suppliersToInvite.Count > 0, emptyMessage);

            foreach (int supplierId in suppliersToInvite)
            {
                await Workflow.Invite(id, supplierId, User);
            }

            int count = suppliersToInvite.Count;
            string message = count == 1
                ? "1 supplier was invited to this round."
                : $"{count} suppliers were invited to this round.";

            ActionFeedback = OrangeFeedback.Popup(
                "Invitations sent!", message, OrangeVariant.Send);
        });
    }

    [HttpPost]
    public Task<IActionResult> InviteExternal(
        int id, string companyName, string email, string? phone = null)
    {
        return Execute(id, () =>
            Workflow.AddExternalSupplier(id, companyName, email, phone, User));
    }

    [HttpPost]
    public Task<IActionResult> CloseBidding(int id)
    {
        return Execute(id, async () =>
        {
            await Workflow.CloseBidding(id, User);
            await AutoCheckOffers(id);
        });
    }

    [HttpPost]
    public Task<IActionResult> Retender(int id, string reason)
    {
        return Execute(id, () => Workflow.Retender(id, reason, User));
    }

    [HttpPost]
    public Task<IActionResult> Proceed(int id)
    {
        return Execute(id, async () =>
        {
            await AutoCheckOffers(id);
            await Workflow.Proceed(id, User);
        });
    }

    [HttpPost]
    public Task<IActionResult> RequestProceed(int id, string justification)
    {
        return Execute(id, () =>
            Workflow.RequestProceedException(id, justification, User));
    }

    // Offer review and evaluation.

    [HttpPost]
    public Task<IActionResult> Compliance(
        int id, int bidId, ComplianceStatus status, string notes, string missing = "")
    {
        return Execute(id, () => Workflow.Compliance(id, bidId, status, notes, missing, User));
    }

    [HttpPost]
    public Task<IActionResult> FinalizeFinancialReview(int id)
    {
        return Execute(id, () => Workflow.FinalizeFinancialReview(id, User));
    }

    [HttpPost]
    public Task<IActionResult> Setup(int id, SessionInput input, CancellationToken ct)
    {
        return Execute(id, () => scheduling.Schedule(id, input, User, ct));
    }

    [HttpPost]
    public Task<IActionResult> EndEvaluation(int id, bool confirmed, string reason)
    {
        return Execute(id, () => Workflow.EndEvaluation(id, confirmed, reason, User));
    }

    [HttpPost]
    public Task<IActionResult> RescheduleEvaluation(
        int id, DateTimeOffset startsAt, DateTimeOffset endsAt, string reason)
    {
        return Execute(id, () =>
            Workflow.RescheduleEvaluation(id, startsAt, endsAt, reason, User));
    }

    [HttpPost]
    public Task<IActionResult> Analyze(int id)
    {
        return Execute(id, async () =>
        {
            await AutoCheckOffers(id);
            await ai.Analyze(id, User, CancellationToken.None);
        });
    }

    [HttpPost]
    public Task<IActionResult> ReviewAi(int id, int analysisId)
    {
        return Execute(id, () => Workflow.ReviewAi(id, analysisId, User));
    }

    // Reports and award.

    [HttpPost]
    public Task<IActionResult> ReviseReport(int id, string correction)
    {
        return Execute(id, () => Workflow.ReviseReport(id, correction, User));
    }

    [HttpPost]
    public Task<IActionResult> Forward(int id)
    {
        return Execute(id, () => Workflow.Forward(id, User));
    }

    [HttpPost]
    public Task<IActionResult> AssignTop(
        int id, Dictionary<TopExecutivePosition, string> executives)
    {
        return Execute(id, () => Workflow.AssignTop(id, executives, User));
    }

    [HttpPost]
    public Task<IActionResult> Award(int id)
    {
        return Execute(id, () => Workflow.Award(id, User));
    }

    [HttpPost, RequestSizeLimit(21 * 1024 * 1024)]
    public Task<IActionResult> Upload(int id, IFormFile file, CancellationToken ct)
    {
        return Execute(id, () => Documents.Upload(id, null, file, User, ct));
    }

    private IActionResult InvalidTenderFields(bool isArabic)
    {
        var fields = ModelState
            .Where(field => field.Value is { Errors.Count: > 0 })
            .ToDictionary(
                field => field.Key,
                field => field.Value!.Errors
                    .Select(error => FieldErrorMessage(error.ErrorMessage, isArabic))
                    .Distinct()
                    .ToArray());

        return BadRequest(new { fields });
    }

    private static string FieldErrorMessage(string message, bool isArabic)
    {
        if (isArabic)
        {
            return "أدخل قيمة صحيحة لهذا الحقل.";
        }

        if (string.IsNullOrWhiteSpace(message))
        {
            return "A field has an invalid value.";
        }

        return message;
    }

    private async Task AutoCheckOffers(int id)
    {
        bool usesLowestPrice = await db.Tenders.AnyAsync(tender =>
            tender.Id == id &&
            tender.PurchaseRequest.EvaluationMethod == TenderEvaluationMethod.LowestPrice);

        if (usesLowestPrice)
        {
            return;
        }

        var bids = await db.Bids.AsNoTracking()
            .Where(bid => bid.Status == BidStatus.Submitted
                && bid.ComplianceStatus == ComplianceStatus.NotChecked
                && bid.TenderInvitation.TenderRound.TenderId == id
                && bid.TenderInvitation.TenderRound.Status == TenderRoundStatus.Closed)
            .Select(bid => new
            {
                bid.Id,
                DocumentCount = db.Documents.Count(document => document.BidId == bid.Id)
            })
            .ToListAsync();

        foreach (var bid in bids)
        {
            bool hasDocuments = bid.DocumentCount > 0;

            var status = hasDocuments
                ? ComplianceStatus.Compliant
                : ComplianceStatus.NonCompliant;

            string notes = hasDocuments
                ? "Checked automatically: the offer and its supporting documents were received."
                : "Checked automatically: no supporting document was attached.";

            string missing = hasDocuments ? "" : "Supporting document";

            try
            {
                await Workflow.Compliance(id, bid.Id, status, notes, missing, User);
            }
            catch (WorkflowException)
            {
                // Leave the offer unchecked so the officer can review it.
            }
        }
    }
}
