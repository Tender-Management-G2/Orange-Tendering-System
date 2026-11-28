using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Services;
using Orange_Tendering_System.Services.Assistant;
using Orange_Tendering_System.ViewModels;

namespace Orange_Tendering_System.Controllers;

[Authorize]
[AutoValidateAntiforgeryToken]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AiChatController(
    AiChatService chat,
    AiChatFileStore files,
    AiKnowledgeService knowledge) : Controller
{
    private const long UploadRequestLimit = AiChatFileStore.MaxUploadBytes + 64 * 1024;

    public sealed record SendRequest(
        int? ConversationId, string? Message, string? Page = null, Guid? ActionId = null);

    public sealed record SaveKnowledgeRequest(
        Guid PreviewId, string? Scope, string? Title, int? ReplaceId = null);

    public sealed record ReviewKnowledgeRequest(int Id, bool Approve);

    private bool UiArabic => UiLanguage.IsArabic(HttpContext);

    [HttpPost, RequestSizeLimit(20_000)]
    public async Task<IActionResult> Send(
        [FromBody] SendRequest? request, CancellationToken ct)
    {
        if (!ModelState.IsValid || request is null)
        {
            return BadRequest(new { error = "Enter a valid question." });
        }

        try
        {
            var reply = await chat.SendAsync(
                User,
                request.ConversationId,
                request.Message,
                ct,
                request.Page,
                UiArabic,
                request.ActionId);

            return Json(reply);
        }
        catch (ChatException error)
        {
            return ChatRequestError(error);
        }
    }

    [HttpGet]
    public IActionResult Help()
    {
        return Json(OrangeHelpKnowledge.Overview(User));
    }

    [HttpGet]
    public async Task<IActionResult> Welcome(CancellationToken ct, string? page = null)
    {
        var auth = await HttpContext.AuthenticateAsync(IdentityConstants.ApplicationScheme);
        string? loginId = null;

        if (auth.Properties?.Items.TryGetValue(OrangeLogin.ItemKey, out var value) == true)
        {
            loginId = value;
        }

        try
        {
            var welcome = await chat.WelcomeAsync(User, UiArabic, ct, page);
            return Json(new { loginId, welcome });
        }
        catch (ChatException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
    }

    [HttpGet]
    public async Task<IActionResult> Conversations(string? page = null)
    {
        var items = await chat.ListAsync(User, page);
        return Json(new { items });
    }

    [HttpGet]
    public async Task<IActionResult> Messages(int id, string? page = null)
    {
        var items = await chat.MessagesAsync(User, id, page);

        if (items is null)
        {
            return NotFound(new { error = "Conversation not found." });
        }

        return Json(new { items });
    }

    [HttpPost]
    public async Task<IActionResult> Delete(int id, string? page = null)
    {
        try
        {
            bool deleted = await chat.DeleteAsync(User, id, page);

            if (!deleted)
            {
                return NotFound(new { error = "Conversation not found." });
            }

            return Json(new { ok = true });
        }
        catch (ChatException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
    }

    [HttpPost]
    [RequestSizeLimit(UploadRequestLimit)]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadRequestLimit)]
    public async Task<IActionResult> Upload(
        [FromForm] int? conversationId,
        IFormFile? file,
        CancellationToken ct,
        [FromForm] string? page = null)
    {
        if (file is null)
        {
            return BadRequest(new { error = "Choose a file to upload." });
        }

        try
        {
            var reply = await chat.UploadAsync(User, conversationId, file, UiArabic, ct, page);
            return Json(reply);
        }
        catch (ChatException error)
        {
            return ChatRequestError(error);
        }
    }

    [HttpGet("/AiChat/Download/{id:guid}")]
    public async Task<IActionResult> Download(Guid id, CancellationToken ct)
    {
        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            var (file, path) = await files.OpenForDownloadAsync(userId, id, ct);
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            return PhysicalFile(path, file.ContentType, file.FileName);
        }
        catch (AiFileException error)
        {
            return StatusCode(error.Status, error.Message);
        }
    }

    [HttpGet]
    public async Task<IActionResult> Knowledge(CancellationToken ct)
    {
        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            var items = await knowledge.ListAsync(userId, ct);
            var pending = User.IsInRole(SystemRoles.Admin)
                ? await knowledge.PendingSharedAsync(userId, ct)
                : [];

            return Json(new { items, pending });
        }
        catch (AiKnowledgeException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
    }

    [HttpPost]
    [RequestSizeLimit(UploadRequestLimit)]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadRequestLimit)]
    public async Task<IActionResult> KnowledgePreview(IFormFile? file, CancellationToken ct)
    {
        if (file is null)
        {
            return BadRequest(new { error = "Choose a file to preview." });
        }

        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            var preview = await knowledge.PreviewAsync(userId, file, UiArabic, ct);
            return Json(preview);
        }
        catch (AiFileException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
        catch (AiKnowledgeException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
    }

    [HttpPost]
    public async Task<IActionResult> KnowledgeSave(
        [FromBody] SaveKnowledgeRequest? request, CancellationToken ct)
    {
        if (request is null || request.PreviewId == Guid.Empty)
        {
            return BadRequest(new { error = "Review the file preview before saving." });
        }

        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            var item = await knowledge.SavePreviewAsync(
                userId, request.PreviewId, request.Scope ?? "",
                request.Title, request.ReplaceId, ct);

            return Json(new { item });
        }
        catch (AiKnowledgeException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
        catch (HttpRequestException)
        {
            return StatusCode(503, new
            {
                error = "The embedding model is unavailable. The knowledge item was not saved; check the configured Ollama embedding model."
            });
        }
    }

    [HttpGet]
    public async Task<IActionResult> KnowledgeSearch(string? q, CancellationToken ct)
    {
        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            var results = await knowledge.SearchAsync(userId, q ?? "", 8, ct);
            return Json(results);
        }
        catch (AiKnowledgeException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
        catch (HttpRequestException)
        {
            return StatusCode(503, new { error = "The search provider is unavailable." });
        }
    }

    [HttpPost]
    public async Task<IActionResult> KnowledgeReview(
        [FromBody] ReviewKnowledgeRequest? request, CancellationToken ct)
    {
        if (request is null || request.Id <= 0)
        {
            return BadRequest(new { error = "Choose a knowledge item." });
        }

        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            await knowledge.ReviewAsync(userId, request.Id, request.Approve, ct);
            return Json(new { ok = true });
        }
        catch (AiKnowledgeException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
    }

    [HttpPost]
    public async Task<IActionResult> KnowledgeDelete(int id, CancellationToken ct)
    {
        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            await knowledge.DeleteAsync(userId, id, ct);
            return Json(new { ok = true });
        }
        catch (AiKnowledgeException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
    }

    [HttpPost]
    public async Task<IActionResult> KnowledgeReindex(int id, CancellationToken ct)
    {
        var userId = AssistantAccess.UserId(User);
        if (userId is null)
        {
            return Challenge();
        }

        try
        {
            await knowledge.ReindexAsync(userId, id, ct);
            return Json(new { ok = true });
        }
        catch (AiKnowledgeException error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
        catch (HttpRequestException)
        {
            return StatusCode(503, new { error = "The embedding model is unavailable." });
        }
    }

    private IActionResult ChatRequestError(ChatException error)
    {
        return StatusCode(error.Status, new
        {
            error = error.Message,
            conversationId = error.ConversationId
        });
    }
}