// Owner: Doulat — Requesting Department only.
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Areas.Department.Services;
using Orange_Tendering_System.Areas.Department.ViewModels;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;
using Orange_Tendering_System.Services;

namespace Orange_Tendering_System.Areas.Department.Controllers;

[Area("Department")]
[Authorize(Roles = SystemRoles.RequestingDepartment)]
public class PurchaseRequestsController : Controller
{
    private readonly ApplicationDbContext db;
    private readonly UserManager<ApplicationUser> users;
    private readonly DepartmentRequestService service;
    private readonly string storageRoot;
    private readonly ILogger<PurchaseRequestsController> logger;

    public PurchaseRequestsController(ApplicationDbContext db, UserManager<ApplicationUser> users,
        IWebHostEnvironment environment, ILogger<PurchaseRequestsController> logger)
    {
        this.db = db;
        this.users = users;
        this.logger = logger;
        service = new(db, users);
        storageRoot = Path.Combine(environment.ContentRootPath, "Areas", "Department", "App_Data", "Uploads");
    }

    // Create a request, save it, and show its details.
    [HttpGet]
    public async Task<IActionResult> Create()
    {
        var user = await GetActiveDepartmentUser();
        if (user is null)
        {
            return Forbid();
        }
        var form = new RequestForm();
        var preparedForm = await PrepareForm(form, user);
        return View(preparedForm);
    }


    [HttpPost, ValidateAntiForgeryToken]
    [RequestSizeLimit(12 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 12 * 1024 * 1024)]
    public Task<IActionResult> Create(RequestForm form, string intent)
    {
        return Save(form, intent, edit: false, id: 0);
    }


    private async Task<IActionResult> Save(RequestForm form, string intent, bool edit, int id)
    {
        var user = await GetActiveDepartmentUser();
        if (user is null)
        {
            return Forbid();
        }
        if ((!edit && form.Id != 0) || (edit && (id <= 0 || form.Id != id)))
        {
            return BadRequest();
        }
        if (intent is not ("save" or "submit"))
        {
            return BadRequest();
        }
        var resubmission = false;
        var hadImage = false;
        if (edit)
        {
            var request = await service.Load(user.DepartmentId!.Value, id, user.Id);
            if (request is null)
            {
                return NotFound();
            }
            if (!RequestDisplay.Editable(request, user.Id))
            {
                return Forbid();
            }
            resubmission = request.SubmittedAt != null;
            form.ExistingDocuments = request.Documents.Where(d => !DepartmentRequestService.IsItemImage(d)).ToList();
            hadImage = request.Documents.Any(DepartmentRequestService.IsItemImage);
            form.ReturnComment = DepartmentRequestService.Form(request).ReturnComment;
            db.ChangeTracker.Clear();
        }
        bool submit = intent == "submit";
        await ValidateForm(form, user, edit, submit, hadImage);

        if (!ModelState.IsValid)
        {
            return View(edit ? "Edit" : "Create", await PrepareForm(form, user));
        }
        try
        {
            var savedId = await service.Save(user, form, submit, storageRoot);
            TempData.Orange((intent, edit) switch
            {
                ("submit", true) when resubmission => OrangeFeedback.Popup("Request resubmitted!", $"PR-{savedId} was sent back to the Sourcing Officer with your corrections.", OrangeVariant.Send),
                ("submit", _) => OrangeFeedback.Popup("Request sent!", $"Your purchase request PR-{savedId} has been successfully sent to the Sourcing Officer.", OrangeVariant.Send),
                (_, false) => OrangeFeedback.Toast("Draft saved!", $"PR-{savedId} is saved as a draft and can be submitted when ready."),
                _ => OrangeFeedback.Toast("Changes saved", $"PR-{savedId} is updated.")
            });
            return RedirectToAction(nameof(Details), new { id = savedId });
        }
        catch (InvalidOperationException ex)
        {
            logger.LogWarning(ex, "Department request could not be saved");
            ModelState.AddModelError("", "The request could not be saved. It may have changed; reload it and try again.");
        }
        catch (Exception ex) when (ex is DbUpdateException or System.Data.Common.DbException or IOException)
        {
            logger.LogError(ex, "Department request save failed");
            ModelState.AddModelError("", "Saving failed. Your changes were not committed. Please try again.");
        }
        return View(edit ? "Edit" : "Create", await PrepareForm(form, user));
    }


    public async Task<IActionResult> Details(int id)
    {
        var user = await GetActiveDepartmentUser();
        if (user is null)
        {
            return Forbid();
        }
        var request = await service.Load(user.DepartmentId!.Value, id, user.Id);
        if (request is null)
        {
            return NotFound();
        }
        return View(new RequestDetails
        {
            Request = request,
            CanEdit = RequestDisplay.Editable(request, user.Id),
            Clarifications = await db.Clarifications.AsNoTracking().Include(c => c.Messages)
                .Where(c => c.PurchaseRequestId == id && (c.FromUserId == user.Id || c.ToUserId == user.Id))
                .OrderByDescending(c => c.CreatedAt).ToListAsync()
        });
    }


    // Browse and edit existing requests.
    public async Task<IActionResult> Index(string? search, string? status, RequestPriority? priority, int page = 1)
    {
        var user = await GetActiveDepartmentUser();
        if (user is null)
        {
            return Forbid();
        }
        var query = service.Requests(user.DepartmentId!.Value, user.Id).AsNoTracking();
        search = search?.Trim();
        if (!string.IsNullOrEmpty(search))
        {
            var reference = search.StartsWith("PR-", StringComparison.OrdinalIgnoreCase) ? search[3..] : search;
            int.TryParse(reference, out var id);
            query = query.Where(r => r.Title.Contains(search) || r.Id == id);
        }
        if (!string.IsNullOrEmpty(status))
        {
            if (!RequestDisplay.Statuses.Contains(status))
            {
                return BadRequest();
            }
            query = status switch
            {
                "Converted to Tender" => query.Where(r => r.Tenders.Any() || r.Status == PurchaseRequestStatus.ConvertedToTender),
                "Accepted" => query.Where(r => !r.Tenders.Any() && (r.Status == PurchaseRequestStatus.Accepted || r.Status == PurchaseRequestStatus.Approved)),
                _ => query.Where(r => !r.Tenders.Any() && r.Status == Enum.Parse<PurchaseRequestStatus>(status.Replace(" ", "")))
            };
        }
        if (priority.HasValue)
        {
            if (!Enum.IsDefined(priority.Value))
            {
                return BadRequest();
            }
            query = query.Where(r => r.Priority == priority);
        }
        var total = await query.CountAsync();
        page = Math.Clamp(page, 1, Math.Max(1, (int)Math.Ceiling(total / 20m)));
        return View(new RequestList
        {
            Search = search,
            Status = status,
            Priority = priority,
            Page = page,
            Total = total,
            UserId = user.Id,
            Requests = await query.OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id)
                .Skip((page - 1) * 20).Take(20).ToListAsync()
        });
    }

    public async Task<IActionResult> Edit(int id)
    {
        var user = await GetActiveDepartmentUser();
        if (user is null)
        {
            return Forbid();
        }
        var request = await service.Load(user.DepartmentId!.Value, id, user.Id);
        if (request is null)
        {
            return NotFound();
        }
        if (!RequestDisplay.Editable(request, user.Id))
        {
            return Forbid();
        }
        return View(await PrepareForm(DepartmentRequestService.Form(request), user));
    }

    [HttpPost, ValidateAntiForgeryToken]
    [RequestSizeLimit(12 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 12 * 1024 * 1024)]
    public Task<IActionResult> Edit(int id, RequestForm form, string intent)
    {
        return Save(form, intent, edit: true, id: id);
    }

    // Inline preview of the item picture for the department that owns the request (private storage, never wwwroot).
    public async Task<IActionResult> ItemImage(int id)
    {
        var user = await GetActiveDepartmentUser();
        if (user is null)
        {
            return Forbid();
        }
        var document = await db.Documents.AsNoTracking().SingleOrDefaultAsync(d => d.Id == id && d.DocumentType == "DepartmentSupportingDocument" && d.ContentType.StartsWith("image/") &&
            d.PurchaseRequest != null && (d.PurchaseRequest.DepartmentId == user.DepartmentId || d.PurchaseRequest.CreatedByUserId == user.Id));
        if (document is null || Path.GetFileName(document.StoragePath) != document.StoragePath)
        {
            return NotFound();
        }
        var path = Path.Combine(storageRoot, document.StoragePath);
        if (!System.IO.File.Exists(path))
        {
            return NotFound();
        }
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return PhysicalFile(path, document.ContentType == "image/png" ? "image/png" : "image/jpeg");
    }


    public async Task<IActionResult> Download(int id)
    {
        var user = await GetActiveDepartmentUser();
        if (user is null)
        {
            return Forbid();
        }
        var document = await db.Documents.AsNoTracking().SingleOrDefaultAsync(d => d.Id == id &&
            d.PurchaseRequest != null && (d.PurchaseRequest.DepartmentId == user.DepartmentId || d.PurchaseRequest.CreatedByUserId == user.Id));
        if (document is null)
        {
            return NotFound();
        }
        // Only files managed by this area are served; shared storage needs a team download contract.
        if (document.DocumentType != "DepartmentSupportingDocument" ||
            Path.GetFileName(document.StoragePath) != document.StoragePath) return NotFound();
        var path = Path.Combine(storageRoot, document.StoragePath);
        if (!System.IO.File.Exists(path))
        {
            return NotFound();
        }
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return PhysicalFile(path, "application/octet-stream", document.FileName);
    }

    // Shared checks and form preparation.
    private async Task<ApplicationUser?> GetActiveDepartmentUser()
    {
        var user = await users.GetUserAsync(User);
        return user is { IsActive: true, DepartmentId: not null } &&
            await db.Departments.AnyAsync(d => d.Id == user.DepartmentId && d.IsActive) ? user : null;
    }

    // Department, requester, date and status come from the signed-in account and the system, never from the form.
    private async Task<RequestForm> PrepareForm(RequestForm form, ApplicationUser user)
    {
        form.Categories = await db.ProcurementCategories.AsNoTracking().Where(c => c.IsActive || form.Items.Select(i => i.CategoryId).Contains(c.Id))
            .OrderBy(c => c.SortOrder).ThenBy(c => c.Name).ToListAsync();
        form.DepartmentId ??= user.DepartmentId;
        form.Departments = await db.Departments.AsNoTracking().Where
            (d => d.IsActive || d.Id == form.DepartmentId).OrderBy(d => d.Name).ToListAsync();

        form.DepartmentName = form.Departments.FirstOrDefault(d => d.Id == form.DepartmentId)?.Name ?? "";

        form.RequesterName = string.IsNullOrWhiteSpace(user.FullName) ? user.Email ?? "" : user.FullName;
        if (form.Id != 0)
        {
            var stored = await db.PurchaseRequests.AsNoTracking().Include(r => r.Tenders).SingleAsync(r => r.Id == form.Id);
            form.Status = RequestDisplay.Status(stored); form.CreatedAt = stored.CreatedAt; form.Title = stored.Title;
            form.ExistingItemImage = await db.Documents.AsNoTracking().Where(d => d.PurchaseRequestId == form.Id && d.DocumentType == "DepartmentSupportingDocument" && d.ContentType.StartsWith("image/")).FirstOrDefaultAsync();
            form.ExistingDocuments = await db.Documents.AsNoTracking().Where(d => d.PurchaseRequestId == form.Id && !(d.DocumentType == "DepartmentSupportingDocument" && d.ContentType.StartsWith("image/"))).ToListAsync();
        }
        return form;
    }

    private async Task ValidateForm(RequestForm form, ApplicationUser user, bool edit, bool submit, bool hadImage)
    {
        form.Items ??= [];
        form.Attachments ??= [];
        form.DepartmentId ??= user.DepartmentId;
        if (!await db.Departments.AnyAsync(d => d.Id == form.DepartmentId && d.IsActive))
            ModelState.AddModelError(nameof(form.DepartmentId), "Choose the department the request is for.");
        if (form.Items.Count is < 1 or > 100)
            ModelState.AddModelError("Items", "Add between 1 and 100 items.");
        for (var i = 0; i < form.Items.Count; i++)
            if (decimal.Round(form.Items[i].Quantity, 3) != form.Items[i].Quantity)
                ModelState.AddModelError($"Items[{i}].Quantity", "Use at most three decimal places.");
        // One item per request: new requests carry exactly one item; older multi-item requests keep the items they already have.
        if (!edit && form.Items.Count > 1) ModelState.AddModelError("Items", "A request covers one item. Create another request for another item.");
        if (form.ItemImage is { } picture) ValidateItemImage(picture);
        if (submit && form.ItemImage == null && (form.RemoveItemImage || !hadImage))
            ModelState.AddModelError("ItemImage", "Upload a picture of the item before submitting.");
        if (form.NeededBy?.Date < DateTime.UtcNow.Date && submit)
            ModelState.AddModelError("NeededBy", "Choose today or a future needed-by date when submitting.");
        if (form.NeededBy?.Date > DateTime.UtcNow.Date.AddYears(3))
            ModelState.AddModelError("NeededBy", "Choose a needed-by date within the next three years.");
        var active = await db.ProcurementCategories.Where(c => c.IsActive).Select(c => c.Id).ToListAsync();
        for (var i = 0; i < form.Items.Count; i++)
        {
            if (form.Items[i].CategoryId is int category && !active.Contains(category))
                ModelState.AddModelError($"Items[{i}].CategoryId", "Choose an active category.");
            if (!UnitsOfMeasure.All.Contains(form.Items[i].Unit ?? ""))
                ModelState.AddModelError($"Items[{i}].Unit", "Choose a unit of measure from the list.");
        }
        if (submit && form.EvaluationMethod is null)
            ModelState.AddModelError(nameof(form.EvaluationMethod), "Choose an evaluation method before submitting.");
        await ValidateAttachments(form.Attachments);
    }

    private void ValidateItemImage(IFormFile file)
    {
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (file.Length is <= 0 or > 3 * 1024 * 1024 || extension is not (".png" or ".jpg" or ".jpeg"))
        { ModelState.AddModelError("ItemImage", "Use a PNG or JPEG picture up to 3 MB."); return; }
        using var stream = file.OpenReadStream();
        var bytes = new byte[8];
        var count = stream.ReadAtLeast(bytes, 8, throwOnEndOfStream: false);
        var valid = extension == ".png" ? count == 8 && bytes.AsSpan().SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })
            : count >= 3 && bytes[0] == 255 && bytes[1] == 216 && bytes[2] == 255;
        if (!valid) ModelState.AddModelError("ItemImage", "The picture's content does not match its extension.");
    }

    private async Task ValidateAttachments(List<IFormFile> files)
    {
        if (files.Count > 5 || files.Sum(f => f.Length) > 10 * 1024 * 1024)
        {
            ModelState.AddModelError("Attachments", "Upload at most five files, up to 10 MB combined.");
            return;
        }
        foreach (var file in files)
        {
            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (file.Length is <= 0 or > 5 * 1024 * 1024 ||
                Path.GetFileName(file.FileName).Length > 260 ||
                extension is not (".pdf" or ".png" or ".jpg" or ".jpeg" or ".docx" or ".xlsx"))
            {
                ModelState.AddModelError("Attachments", "Use PDF, PNG, JPEG, DOCX or XLSX files up to 5 MB each.");
                continue;
            }
            await using var stream = file.OpenReadStream();
            var bytes = new byte[8];
            var count = await stream.ReadAtLeastAsync(bytes, 8, throwOnEndOfStream: false);
            var valid = extension switch
            {
                ".pdf" => count >= 5 && bytes.AsSpan(0, 5).SequenceEqual("%PDF-"u8),
                ".png" => count == 8 && bytes.AsSpan().SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }),
                ".jpg" or ".jpeg" => count >= 3 && bytes[0] == 255 && bytes[1] == 216 && bytes[2] == 255,
                _ => count >= 4 && bytes[0] == 80 && bytes[1] == 75 && bytes[2] == 3 && bytes[3] == 4
            };
            if (!valid) ModelState.AddModelError("Attachments", "A file's content does not match its extension.");
        }
    }

}
