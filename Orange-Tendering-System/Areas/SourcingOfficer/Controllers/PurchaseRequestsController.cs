using System.Data;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;
using Orange_Tendering_System.Services;

namespace Orange_Tendering_System.Areas.SourcingOfficer.Controllers;

[Area("SourcingOfficer")]
[Authorize(Roles = SystemRoles.SourcingOfficer)]
public class PurchaseRequestsController(ApplicationDbContext db) : Controller
{
    private const string SupportingDocument = "DepartmentSupportingDocument";

    // Open the purchase request so the officer can review it.
    public async Task<IActionResult> Review(int id)
    {
        var request = await db.PurchaseRequests
            .AsNoTracking()
            .Include(request => request.Department)
            .Include(request => request.CreatedByUser)
            .Include(request => request.Items)
                .ThenInclude(item => item.Category)
            .Include(request => request.Documents)
            .Include(request => request.Reviews)
            .Include(request => request.Tenders)
            .AsSplitQuery()
            .SingleOrDefaultAsync(request => request.Id == id);

        if (request is null)
        {
            return NotFound();
        }

        return View(request);
    }

    // Save the decision when the officer submits the review form.
    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Review(int id, ReviewDecision decision, string? comment)
    {
        if (decision is not (ReviewDecision.Accepted or
            ReviewDecision.Returned or ReviewDecision.Rejected))
        {
            return BadRequest();
        }

        comment = comment?.Trim();

        bool needsComment =
            decision is ReviewDecision.Returned or ReviewDecision.Rejected;

        if (needsComment && string.IsNullOrWhiteSpace(comment))
        {
            return BadRequest(
                "Record the reason or the additional documents required before returning or rejecting the request.");
        }

        if (comment?.Length > 2000)
        {
            return BadRequest("The comment must be 2000 characters or fewer.");
        }

        string reviewerId = User.FindFirst(ClaimTypes.NameIdentifier)!.Value;

        // Lock this request until the decision is saved.
        await using var transaction =
            await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        bool requestExists = await db.PurchaseRequests
            .FromSqlInterpolated(
                $"SELECT * FROM PurchaseRequests WITH (UPDLOCK,HOLDLOCK) WHERE Id={id}")
            .AnyAsync();

        if (!requestExists)
        {
            return NotFound();
        }

        var request = await db.PurchaseRequests
            .Include(request => request.Reviews)
            .Include(request => request.Items)
            .Include(request => request.Tenders)
            .SingleAsync(request => request.Id == id);

        if (request.Status != PurchaseRequestStatus.Submitted)
        {
            return OpenAlreadyReviewedRequest(request, decision);
        }

        var reviewedAt = DateTime.UtcNow;

        UpdateReview(request, decision, comment, reviewerId, reviewedAt);
        AddNotifications(request, decision, comment, reviewerId, reviewedAt);
        AddAuditLog(request, decision, comment, reviewerId, reviewedAt);

        await db.SaveChangesAsync();
        await transaction.CommitAsync();

        return ShowReviewResult(id, decision);
    }

    public async Task<IActionResult> Index()
    {
        var requests = await db.PurchaseRequests
            .AsNoTracking()
            .Include(request => request.Department)
            .Include(request => request.Tenders)
            .OrderByDescending(request => request.SubmittedAt ?? request.CreatedAt)
            .ToListAsync();

        return View(requests);
    }

    [HttpGet]
    public async Task<IActionResult> Prepare(int id)
    {
        var request = await db.PurchaseRequests
            .AsNoTracking()
            .Where(request => request.Id == id)
            .Select(request => new
            {
                request.Status,
                TenderId = request.Tenders
                    .Select(tender => (int?)tender.Id)
                    .FirstOrDefault()
            })
            .SingleOrDefaultAsync();

        if (request is null)
        {
            return NotFound();
        }

        if (request.TenderId is int tenderId)
        {
            return RedirectToAction("Index", "Workflow", new { open = tenderId });
        }

        if (request.Status != PurchaseRequestStatus.Accepted)
        {
            return RedirectToAction(nameof(Review), new { id });
        }

        return RedirectToAction("Index", "Workflow", new { request = id });
    }

    public Task<IActionResult> Download(
        int id, [FromServices] IWebHostEnvironment environment)
    {
        return OpenFile(id, environment, showImage: false);
    }

    public Task<IActionResult> ItemImage(
        int id, [FromServices] IWebHostEnvironment environment)
    {
        return OpenFile(id, environment, showImage: true);
    }

    private static void UpdateReview(
        PurchaseRequest request,
        ReviewDecision decision,
        string? comment,
        string reviewerId,
        DateTime reviewedAt)
    {
        request.Status = decision switch
        {
            ReviewDecision.Accepted => PurchaseRequestStatus.Accepted,
            ReviewDecision.Returned => PurchaseRequestStatus.Returned,
            _ => PurchaseRequestStatus.Rejected
        };

        // Submitting the request normally creates this pending review.
        var review = request.Reviews
            .Where(review => review.Decision == ReviewDecision.Pending)
            .OrderByDescending(review => review.SubmissionNumber)
            .FirstOrDefault();

        if (review is null)
        {
            int submissionNumber = request.Reviews
                .Select(review => review.SubmissionNumber)
                .DefaultIfEmpty(0)
                .Max() + 1;

            review = new PurchaseRequestReview
            {
                PurchaseRequestId = request.Id,
                SubmissionNumber = submissionNumber,
                SubmittedAt = reviewedAt,
                SubmittedSnapshotJson = CreateSnapshot(request)
            };

            request.Reviews.Add(review);
        }

        review.Decision = decision;
        review.Comment = comment;
        review.ReviewedByUserId = reviewerId;
        review.ReviewedAt = reviewedAt;
    }

    private static string CreateSnapshot(PurchaseRequest request)
    {
        return JsonSerializer.Serialize(new
        {
            request.Title,
            request.Justification,
            request.Priority,
            request.NeededBy,
            Items = request.Items.Select(item => new
            {
                item.Name,
                item.CategoryId,
                item.Specifications,
                item.Quantity,
                item.Unit
            })
        });
    }

    private void AddNotifications(
        PurchaseRequest request,
        ReviewDecision decision,
        string? comment,
        string reviewerId,
        DateTime reviewedAt)
    {
        db.Notifications.Add(new Notification
        {
            UserId = request.CreatedByUserId,
            Title = "Purchase request decision",
            Message = $"{decision}: {comment}",
            Link = $"/Department/PurchaseRequests/Details/{request.Id}",
            CreatedAt = reviewedAt
        });

        if (decision == ReviewDecision.Accepted)
        {
            db.Notifications.Add(new Notification
            {
                UserId = reviewerId,
                Title = "Prepare the tender",
                Message = $"PR-{request.Id} ({request.Title}) is accepted. Prepare its tender: requirements, documents and the evaluation committee.",
                Link = $"/SourcingOfficer/PurchaseRequests/Prepare/{request.Id}",
                CreatedAt = reviewedAt
            });
        }
    }

    private void AddAuditLog(
        PurchaseRequest request,
        ReviewDecision decision,
        string? comment,
        string reviewerId,
        DateTime reviewedAt)
    {
        db.AuditLogs.Add(new AuditLog
        {
            UserId = reviewerId,
            EntityName = "PurchaseRequest",
            EntityId = request.Id.ToString(),
            Action = "PurchaseRequestReview" + decision,
            CreatedAt = reviewedAt,
            NewValues = JsonSerializer.Serialize(new
            {
                Decision = decision.ToString(),
                Comment = comment,
                ReviewedAt = reviewedAt
            })
        });
    }

    private IActionResult OpenAlreadyReviewedRequest( PurchaseRequest request, ReviewDecision decision)
    {
        int id = request.Id;

        if (decision == ReviewDecision.Accepted &&
            request.Status == PurchaseRequestStatus.Accepted)
        {
            return RedirectToAction(nameof(Prepare), new { id });
        }

        TempData.Orange(OrangeFeedback.Popup(
            "Already reviewed",
            $"PR-{id} was already reviewed ({request.Status}).",
            OrangeVariant.Return));

        return RedirectToAction(nameof(Index));
    }

    private IActionResult ShowReviewResult(int id, ReviewDecision decision)
    {
        if (decision == ReviewDecision.Accepted)
        {
            TempData.Orange(OrangeFeedback.Popup(
                "Request accepted!",
                $"PR-{id} is accepted. Its items and details are already filled in: " +
                $"complete the tender preparation.",
                OrangeVariant.Approve));

            return RedirectToAction(nameof(Prepare), new { id });
        }

        if (decision == ReviewDecision.Returned)
        {
            TempData.Orange(OrangeFeedback.Popup(
                "Request returned for correction",
                $"PR-{id} went back to the department with your comments.",
                OrangeVariant.Return));
        }
        else
        {
            TempData.Orange(OrangeFeedback.Popup(
                "Request rejected",
                $"The rejection of PR-{id} and its reason are recorded.",
                OrangeVariant.Return));
        }

        return RedirectToAction(nameof(Index));
    }

    private async Task<IActionResult> OpenFile(
        int id, IWebHostEnvironment environment, bool showImage)
    {
        var query = db.Documents.AsNoTracking()
            .Where(document => document.Id == id &&
                document.PurchaseRequestId != null &&
                document.DocumentType == SupportingDocument);

        if (showImage)
        {
            query = query.Where(document => document.ContentType.StartsWith("image/"));
        }

        var document = await query.SingleOrDefaultAsync();

        if (document is null ||
            Path.GetFileName(document.StoragePath) != document.StoragePath)
        {
            return NotFound();
        }

        string path = Path.Combine(
            environment.ContentRootPath,
            "Areas", "Department", "App_Data", "Uploads", document.StoragePath);

        if (!System.IO.File.Exists(path))
        {
            return NotFound();
        }

        Response.Headers["X-Content-Type-Options"] = "nosniff";

        if (showImage)
        {
            string contentType = document.ContentType == "image/png"
                ? "image/png"
                : "image/jpeg";

            return PhysicalFile(path, contentType);
        }

        return PhysicalFile(path, "application/octet-stream", document.FileName);
    }
}