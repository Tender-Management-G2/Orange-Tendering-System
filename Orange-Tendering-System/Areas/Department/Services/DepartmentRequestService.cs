using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Areas.Department.ViewModels;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;

namespace Orange_Tendering_System.Areas.Department.Services;

public sealed class DepartmentRequestService(
    ApplicationDbContext db,
    UserManager<ApplicationUser> users)
{
    private const string SupportingDocument = "DepartmentSupportingDocument";

    public async Task<int> Save(
        ApplicationUser user, RequestForm form, bool submit, string storageRoot)
    {
        ValidateEvaluationMethod(form, submit);

        var newFiles = new List<string>();
        var oldFiles = new List<string>();

        await using var transaction =await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        PurchaseRequest request;

        try
        {
            request = await GetRequestToSave(user, form);

            string?oldSnapshot = form.Id == 0 ? null:JsonSerializer.Serialize(Snapshot(request));

            await CopyFormToRequest(request, form);
            await SaveFiles(request, form, user.Id, storageRoot, newFiles, oldFiles);

            if (submit)
            {
                MarkSubmitted(request);
            }

            // Save first so a new request has an ID for its links and audit record.
            await db.SaveChangesAsync();

            if (submit)
            {
                await NotifyOfficers(request);
            }

            AddAuditLog(request, user.Id, submit, oldSnapshot);
            await db.SaveChangesAsync();

            await transaction.CommitAsync();
        }
        catch
        {
            foreach (var path in newFiles)
            {
                File.Delete(path);
            }

            throw;
        }

        // Old files can be removed after the database commit.
        foreach (var path in oldFiles)
        {
            try
            {
                File.Delete(path);
            }
            catch (IOException)
            {
                // The document record has already been removed.
            }
        }

        return request.Id;
    }

    public IQueryable<PurchaseRequest> Requests(int departmentId, string? userId = null)
    {
        return db.PurchaseRequests
            .Where(request => request.DepartmentId == departmentId ||
                (userId != null && request.CreatedByUserId == userId))
            .Include(request => request.Tenders);
    }

    public Task<PurchaseRequest?> Load(int departmentId, int id, string? userId = null)
    {
        return Requests(departmentId, userId)
            .Include(request => request.Items)
                .ThenInclude(item => item.Category)
            .Include(request => request.Documents)
            .Include(request => request.Reviews)
                .ThenInclude(review => review.ReviewedByUser)
            .Include(request => request.Department)
            .Include(request => request.CreatedByUser)
            .AsSplitQuery()
            .SingleOrDefaultAsync(request => request.Id == id);
    }

    private static void ValidateEvaluationMethod(RequestForm form, bool submit)
    {
        var method = form.EvaluationMethod;

        if ((submit && method == null) ||
            (method.HasValue && !Enum.IsDefined(method.Value)))
        {
            throw new InvalidOperationException(
                "Choose a valid evaluation method before submitting.");
        }
    }

    private async Task<PurchaseRequest> GetRequestToSave(
        ApplicationUser user, RequestForm form)
    {
        if (form.Id == 0)
        {
            var newRequest = new PurchaseRequest
            {
                DepartmentId = form.DepartmentId ?? user.DepartmentId!.Value,
                CreatedByUserId = user.Id,
                CreatedAt = DateTime.UtcNow
            };

            db.PurchaseRequests.Add(newRequest);
            return newRequest;
        }

        var request = await Load(user.DepartmentId!.Value, form.Id, user.Id)
            ?? throw new InvalidOperationException("The request is no longer available.");

        if (!RequestDisplay.Editable(request, user.Id) || Version(request) != form.Version)
        {
            throw new InvalidOperationException(
                "This request changed or can no longer be edited. Reload it before saving.");
        }

        return request;
    }

    private async Task CopyFormToRequest(PurchaseRequest request, RequestForm form)
    {
        if (form.Id != 0)
        {
            db.PurchaseRequestItems.RemoveRange(request.Items);
        }

        request.DepartmentId = form.DepartmentId ?? request.DepartmentId;

        string departmentName = await db.Departments
            .Where(department => department.Id == request.DepartmentId)
            .Select(department => department.Name)
            .SingleAsync();

        await db.ProcurementCategories.LoadAsync();

        var itemNames = form.Items.Select(item => item.Name.Trim()).ToList();
        request.Title = GenerateTitle(itemNames, departmentName);
        request.Justification = form.Justification.Trim();
        request.Priority = form.Priority;
        request.EvaluationMethod = form.EvaluationMethod;
        request.NeededBy = form.NeededBy?.Date;

        request.Items = form.Items.Select(item => new PurchaseRequestItem
        {
            Name = item.Name.Trim(),
            Specifications = item.Specifications?.Trim(),
            CategoryId = item.CategoryId,
            Category = item.CategoryId is int categoryId
                ? db.ProcurementCategories.Local.FirstOrDefault(category => category.Id == categoryId)
                : null,
            Quantity = item.Quantity,
            Unit = item.Unit.Trim()
        }).ToList();
    }

    private async Task SaveFiles(
        PurchaseRequest request, RequestForm form, string userId,
        string storageRoot, List<string> newFiles, List<string> oldFiles)
    {
        var currentImage = request.Documents.FirstOrDefault(IsItemImage);

        if (currentImage != null && (form.RemoveItemImage || form.ItemImage != null))
        {
            oldFiles.Add(Path.Combine(storageRoot, currentImage.StoragePath));
            request.Documents.Remove(currentImage);
            db.Documents.Remove(currentImage);
        }

        if (form.ItemImage is { } image)
        {
            var document = await SaveFile(image, userId, storageRoot, newFiles, isImage: true);
            request.Documents.Add(document);
        }

        foreach (var attachment in form.Attachments)
        {
            var document = await SaveFile(
                attachment, userId, storageRoot, newFiles, isImage: false);

            request.Documents.Add(document);
        }
    }

    private static async Task<Document> SaveFile(
        IFormFile file, string userId, string storageRoot,
        List<string> newFiles, bool isImage)
    {
        Directory.CreateDirectory(storageRoot);

        string fileName = Path.GetFileName(file.FileName);
        string extension = Path.GetExtension(fileName).ToLowerInvariant();
        string storedName = Guid.NewGuid().ToString("N") + extension;
        string path = Path.Combine(storageRoot, storedName);

        newFiles.Add(path);

        await using (var output = new FileStream(
            path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            await file.CopyToAsync(output);
        }

        string contentType = "application/octet-stream";

        if (isImage)
        {
            fileName = "Item image - " + fileName;
            contentType = extension == ".png" ? "image/png" : "image/jpeg";
        }

        return new Document
        {
            FileName = fileName,
            StoragePath = storedName,
            ContentType = contentType,
            SizeBytes = file.Length,
            DocumentType = SupportingDocument,
            UploadedAt = DateTime.UtcNow,
            UploadedByUserId = userId
        };
    }

    private static void MarkSubmitted(PurchaseRequest request)
    {
        var submittedAt = DateTime.UtcNow;
        int nextSubmission = request.Reviews
            .Select(review => review.SubmissionNumber)
            .DefaultIfEmpty()
            .Max() + 1;

        request.Status = PurchaseRequestStatus.Submitted;
        request.SubmittedAt = submittedAt;
        request.Reviews.Add(new PurchaseRequestReview
        {
            SubmissionNumber = nextSubmission,
            SubmittedAt = submittedAt,
            SubmittedSnapshotJson = JsonSerializer.Serialize(Snapshot(request)),
            Decision = ReviewDecision.Pending
        });
    }

    private async Task NotifyOfficers(PurchaseRequest request)
    {
        var officers = await users.GetUsersInRoleAsync(SystemRoles.SourcingOfficer);

        foreach (var officer in officers.Where(officer => officer.IsActive))
        {
            db.Notifications.Add(new Notification
            {
                UserId = officer.Id,
                Title = "Purchase request submitted",
                Message = $"PR-{request.Id}: {request.Title}",
                Link = $"/SourcingOfficer/PurchaseRequests/Review/{request.Id}",
                CreatedAt = DateTime.UtcNow
            });
        }
    }

    private void AddAuditLog(
        PurchaseRequest request, string userId, bool submit, string? oldSnapshot)
    {
        db.AuditLogs.Add(new AuditLog
        {
            UserId = userId,
            Action = submit ? "DepartmentSubmit" : "DepartmentSave",
            EntityName = nameof(PurchaseRequest),
            EntityId = request.Id.ToString(),
            OldValues = oldSnapshot,
            NewValues = JsonSerializer.Serialize(Snapshot(request)),
            CreatedAt = DateTime.UtcNow
        });
    }

    public static RequestForm Form(PurchaseRequest request)
    {
        string? returnComment = null;

        if (request.Status == PurchaseRequestStatus.Returned)
        {
            returnComment = request.Reviews
                .OrderByDescending(review => review.SubmissionNumber)
                .FirstOrDefault()?.Comment;
        }

        return new RequestForm
        {
            Id = request.Id,
            Version = Version(request),
            Title = request.Title,
            DepartmentId = request.DepartmentId,
            Justification = request.Justification,
            Priority = request.Priority,
            EvaluationMethod = request.EvaluationMethod,
            NeededBy = request.NeededBy,
            Items = Snapshot(request).Items,
            ExistingDocuments = request.Documents
                .Where(document => !IsItemImage(document)).ToList(),
            ExistingItemImage = request.Documents.FirstOrDefault(IsItemImage),
            ReturnComment = returnComment
        };
    }

    public static bool IsItemImage(Document document)
    {
        return document.DocumentType == SupportingDocument &&
            document.ContentType.StartsWith("image/", StringComparison.Ordinal);
    }

    public static string GenerateTitle(IReadOnlyList<string> itemNames, string department)
    {
        string first = itemNames.FirstOrDefault(name => !string.IsNullOrWhiteSpace(name))
            ?.Trim() ?? "Request";

        int more = itemNames.Count - 1;
        string extraItems = "";

        if (more > 0)
        {
            string itemLabel = more == 1 ? "item" : "items";
            extraItems = $" + {more} more {itemLabel}";
        }

        string suffix = $"{extraItems} — {department}";
        int room = Math.Max(10, 200 - suffix.Length);

        if (first.Length > room)
        {
            first = first[..(room - 1)].TrimEnd() + "…";
        }

        string title = first + suffix;
        return title.Length <= 200 ? title : title[..200];
    }

    public static string Version(PurchaseRequest request)
    {
        var versionData = new
        {
            request.Id,
            request.Status,
            request.SubmittedAt,
            Content = Snapshot(request),
            Reviews = request.Reviews.OrderBy(review => review.Id).Select(review => new
            {
                review.Id,
                review.Decision,
                review.Comment,
                review.ReviewedAt
            }),
            Tenders = request.Tenders.OrderBy(tender => tender.Id).Select(tender => tender.Id)
        };

        string json = JsonSerializer.Serialize(versionData);
        byte[] hash = SHA256.HashData(Encoding.UTF8.GetBytes(json));

        return Convert.ToHexString(hash);
    }

    private static RequestSnapshot Snapshot(PurchaseRequest request)
    {
        var items = request.Items.OrderBy(item => item.Id).Select(item => new RequestItemForm
        {
            Name = item.Name,
            CategoryId = item.CategoryId,
            CategoryName = item.Category?.Name,
            Specifications = item.Specifications,
            Quantity = item.Quantity,
            Unit = item.Unit
        }).ToList();

        var fileNames = request.Documents.OrderBy(document => document.Id)
            .Select(document => document.FileName)
            .ToList();

        return new RequestSnapshot(
            request.Title, request.Justification, request.Priority,
            request.NeededBy, items, fileNames, request.EvaluationMethod);
    }
}