// ORANGE TENDER MANAGEMENT SYSTEM
// Module: Sourcing Officer / Orange Intelligence
// One controller, two parts:
//   1. Overview, Suppliers and Tenders tabs: every action loads the user's authorized data through IntelligenceService
//      and returns JSON that the page scripts (wwwroot/js/intelligence-*.js) draw.
//   2. AI Studio (Gemini): SupplierSummary, AskSupplier and StartVoice, used by intelligence-ai.js and intelligence-audio.js,
//      served by IntelligenceAiService (Services/Intelligence/IntelligenceAiService.cs).
// Everything here is read-only with respect to procurement data.
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Services;
using Orange_Tendering_System.Services.Intelligence;

namespace Orange_Tendering_System.Controllers;

// Only Sourcing Officers may open this page. Every POST must carry the anti-forgery token (RequestVerificationToken header).
// AgentAntiforgeryFailure (Services/AgentAntiforgeryFailureAttribute.cs) turns a missing or wrong token into a clear JSON 400.
// NoStore: the browser never caches these answers, so a user always sees current, authorized data.
[Authorize(Roles = SystemRoles.SourcingOfficer)]
[AutoValidateAntiforgeryToken, AgentAntiforgeryFailure, ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class IntelligenceController : Controller
{
    private readonly IntelligenceService intelligence;
    private readonly IntelligenceExportService exports;
    private readonly IntelligenceAiService ai;
    private readonly ILogger<IntelligenceController> logger;

    // CONSTRUCTOR — dependency injection.
    // ASP.NET Core creates the controller for each request and passes the registered services (Program.cs):
    // IntelligenceService (tab data), IntelligenceExportService (Excel/PDF files), IntelligenceAiService (Gemini)
    // and a logger used only for failed Gemini calls. It only stores them; no data is loaded here.
    public IntelligenceController(IntelligenceService intelligence, IntelligenceExportService exports, IntelligenceAiService ai,
        ILogger<IntelligenceController> logger)
    {
        this.intelligence = intelligence;
        this.exports = exports;
        this.ai = ai;
        this.logger = logger;
    }

    // Request bodies of the AI Studio actions.
    public sealed record SupplierRequest(int SupplierId);
    public sealed record AskRequest(int SupplierId, string? Question);

    // ACCESS GUARD — runs before every action of this controller.
    // A supplier account never reaches this workspace, even if it also has the Sourcing Officer role:
    // the request is answered with 403 Forbidden before the action runs. No database access.
    public override void OnActionExecuting(Microsoft.AspNetCore.Mvc.Filters.ActionExecutingContext context)
    {
        if (User.IsInRole(SystemRoles.Supplier)) context.Result = Forbid();
    }

    // PAGE SHELL — GET /Intelligence.
    // Returns Views/Intelligence/Index.cshtml (Overview, Suppliers, Tenders and AI Studio tabs) with its title
    // and body class. It sends no procurement data: each tab's script then calls the JSON actions below.
    [HttpGet]
    public IActionResult Index()
    {
        ViewData["Title"] = "Orange Intelligence";
        ViewData["BodyClass"] = "radar-page";
        return View();
    }

    // ---------- Tab 1: Overview ----------

    // OVERVIEW TAB — KPI tiles, Tender Lifecycle funnel and "Worth your attention".
    // GET /Intelligence/Overview?from=2026-01-01&to=2026-06-30&refresh=false
    // Input: the optional date range and the refresh flag (true = skip the 60-second cache).
    // Output: OverviewData as JSON, built by IntelligenceService.GetOverviewAsync (used by intelligence-overview.js).
    [HttpGet]
    public async Task<IActionResult> Overview(string? from, string? to, bool refresh, CancellationToken ct)
    {
        OverviewData overview = await intelligence.GetOverviewAsync(from, to, refresh, ct);
        return Json(overview);
    }

    // ---------- Tab 2: Suppliers ----------

    // SUPPLIERS TAB — KPIs, Supplier Universe, Market snapshot, Supplier directory, Performance Analytics
    // and Market relationships, all from one response.
    // GET /Intelligence/Suppliers?from=&to=&department=&category=&activity=all&search=
    // Copies the query-string filters into SupplierFilters (empty text = no filter, activity defaults to "all"),
    // then returns SuppliersData as JSON from IntelligenceService.GetSuppliersAsync.
    [HttpGet]
    public async Task<IActionResult> Suppliers(string? from, string? to, string? department, string? category, string? activity,
        string? search, bool refresh, CancellationToken ct)
    {
        SupplierFilters filters = new SupplierFilters();
        filters.Department = department ?? "";
        filters.Category = category ?? "";
        filters.Activity = activity ?? "all";
        filters.Search = search ?? "";
        SuppliersData suppliers = await intelligence.GetSuppliersAsync(from, to, filters, refresh, ct);
        return Json(suppliers);
    }

    // SUPPLIERS TAB — supplier details panel (opened by clicking a supplier).
    // GET /Intelligence/SupplierDetails?supplierId=12&from=&to=
    // Returns SupplierDetails as JSON, or 404 when the supplier is outside the user's authorized scope
    // (the service returns null in that case).
    [HttpGet]
    public async Task<IActionResult> SupplierDetails(int supplierId, string? from, string? to, CancellationToken ct)
    {
        SupplierDetails? details = await intelligence.GetSupplierDetailsAsync(supplierId, from, to, ct);
        if (details == null)
        {
            return NotFound(new { error = "This supplier is not in your authorized scope." });
        }
        return Json(details);
    }

    // SUPPLIERS TAB — Supplier Offer Comparison.
    // GET /Intelligence/CompareSuppliers?supplierA=3&supplierB=7
    // Rejects missing or identical ids with 400, returns 404 when either supplier is out of scope,
    // otherwise the list of OfferComparison rows as JSON (whole history, not the date filter).
    [HttpGet]
    public async Task<IActionResult> CompareSuppliers(int supplierA, int supplierB, CancellationToken ct)
    {
        if (supplierA <= 0 || supplierB <= 0 || supplierA == supplierB)
        {
            return BadRequest(new { error = "Choose two different suppliers." });
        }
        List<OfferComparison>? rows = await intelligence.CompareSuppliersAsync(supplierA, supplierB, ct);
        if (rows == null)
        {
            return NotFound(new { error = "A selected supplier is not in your authorized scope." });
        }
        return Json(rows);
    }

    // SUPPLIERS TAB — "What-if: market dependency" simulation.
    // POST /Intelligence/Simulate   body: { "from": "", "to": "", "supplierIds": [3, 7] }
    // Replays the recorded period without the chosen suppliers and returns SimulationResult as JSON.
    // Returns 400 when no supplier was chosen or a chosen supplier is out of scope. Nothing is saved.
    [HttpPost]
    public async Task<IActionResult> Simulate([FromBody] SimulateRequest request, CancellationToken ct)
    {
        SimulationResult? result = await intelligence.SimulateAsync(request, ct);
        if (result == null)
        {
            return BadRequest(new { error = "Choose one or more existing suppliers to exclude." });
        }
        return Json(result);
    }

    // ---------- Tab 3: Tenders ----------

    // TENDERS TAB — tender list, Supplier Participation by Bidding Cycle, By department and Official awards.
    // GET /Intelligence/Tenders?from=&to=&refresh=false
    // Returns TendersData as JSON from IntelligenceService.GetTendersAsync (used by intelligence-tenders.js).
    [HttpGet]
    public async Task<IActionResult> Tenders(string? from, string? to, bool refresh, CancellationToken ct)
    {
        TendersData tenders = await intelligence.GetTendersAsync(from, to, refresh, ct);
        return Json(tenders);
    }

    // TENDERS TAB — the selected tender: its KPIs, Tender Lifecycle and Offers by Bidding Cycle.
    // GET /Intelligence/TenderDetails?tenderId=5&from=&to=
    // Returns TenderDetails as JSON, or 404 when the tender is outside the user's scope or has no
    // bidding cycle in the chosen period.
    [HttpGet]
    public async Task<IActionResult> TenderDetails(int tenderId, string? from, string? to, CancellationToken ct)
    {
        TenderDetails? details = await intelligence.GetTenderDetailsAsync(tenderId, from, to, ct);
        if (details == null)
        {
            return NotFound(new { error = "This tender is not in your authorized scope and period." });
        }
        return Json(details);
    }

    // TENDERS TAB — export buttons (tender summary, lifecycle and offers reports).
    // POST /Intelligence/Export   body: { "format": "xlsx", "reportType": "tender_offers", "tenderId": 5, "roundId": 9 }
    // Returns the file itself (Excel, Word or PDF) with Cache-Control: no-store; the browser saves it.
    // A request the export service refuses (IntelligenceExportException) becomes a 400 with its message.
    [HttpPost]
    public async Task<IActionResult> Export([FromBody] ExportRequest request, CancellationToken ct)
    {
        try
        {
            ExportFile file = await exports.BuildAsync(request, ct);
            Response.Headers.CacheControl = "no-store";
            return File(file.Bytes, file.ContentType, file.FileName);
        }
        catch (IntelligenceExportException e)
        {
            return BadRequest(new { error = e.Message });
        }
    }

    // ---------- AI Studio (Gemini) ----------

    // AI STUDIO — A. AI Supplier Summary button.
    // POST /Intelligence/SupplierSummary   body: { "supplierId": 3 }
    // Asks Gemini a fixed question (a 3-4 sentence activity summary) about the supplier's facts
    // through AnswerAsync, and returns { answer } as JSON.
    [HttpPost]
    public async Task<IActionResult> SupplierSummary([FromBody] SupplierRequest request, CancellationToken ct)
    {
        string question = "Write a short summary (3 to 4 sentences) of this supplier's procurement activity.";
        return await AnswerAsync(request.SupplierId, question, ct);
    }

    // AI STUDIO — B. Text Chat.
    // POST /Intelligence/AskSupplier   body: { "supplierId": 3, "question": "..." }
    // Trims the question and rejects an empty one or one over 1000 characters with 400;
    // otherwise sends the facts and the question to Gemini through AnswerAsync and returns { answer }.
    [HttpPost]
    public async Task<IActionResult> AskSupplier([FromBody] AskRequest request, CancellationToken ct)
    {
        string question = (request.Question ?? "").Trim();
        if (question.Length == 0 || question.Length > 1000)
        {
            return BadRequest(new { error = "Write a question of up to 1000 characters." });
        }
        return await AnswerAsync(request.SupplierId, question, ct);
    }

    // AI STUDIO — C. Live Voice Call button.
    // POST /Intelligence/StartVoice   body: { "supplierId": 3 }
    // Reads the supplier facts (404 when out of scope), asks IntelligenceAiService for a single-use
    // Gemini Live token carrying those facts, and returns { token, model }. The browser then connects
    // to Gemini directly with that token, so the API key never reaches the browser.
    [HttpPost]
    public async Task<IActionResult> StartVoice([FromBody] SupplierRequest request, CancellationToken ct)
    {
        // Authorization: the facts are null when the supplier is outside this user's scope.
        string? facts = await ai.GetSupplierFactsAsync(request.SupplierId, ct);
        if (facts == null)
        {
            return NotFound(new { error = "This supplier is not in your authorized scope." });
        }
        try
        {
            string token = await ai.CreateLiveTokenAsync(facts, ct);
            return Json(new { token, model = ai.LiveModel });
        }
        catch (Exception e) when (e is GeminiException or HttpRequestException)
        {
            return GeminiError(e);
        }
    }

    // AI STUDIO — shared helper of SupplierSummary and AskSupplier.
    // 1. Reads the supplier facts; null means out of scope -> 404, and nothing is sent to Gemini.
    // 2. Sends the facts and the question to Gemini once and returns { answer } as JSON.
    // Gemini or network failures are turned into a JSON error by GeminiError.
    private async Task<IActionResult> AnswerAsync(int supplierId, string question, CancellationToken ct)
    {
        // Authorization: the facts are null when the supplier is outside this user's scope, so nothing is sent to Gemini.
        string? facts = await ai.GetSupplierFactsAsync(supplierId, ct);
        if (facts == null)
        {
            return NotFound(new { error = "This supplier is not in your authorized scope." });
        }
        try
        {
            string answer = await ai.AskGeminiAsync(facts, question, ct);
            return Json(new { answer });
        }
        catch (Exception e) when (e is GeminiException or HttpRequestException)
        {
            return GeminiError(e);
        }
    }

    // AI STUDIO — shared error response of the summary, chat and voice actions.
    // Logs a warning, then returns the GeminiException's own status code and message,
    // or 503 "Gemini could not be reached" for a network failure (HttpRequestException).
    private ObjectResult GeminiError(Exception e)
    {
        logger.LogWarning("Gemini request failed: {Message}", e.Message);
        if (e is GeminiException gemini)
        {
            return StatusCode(gemini.StatusCode, new { error = gemini.Message });
        }
        return StatusCode(503, new { error = "Gemini could not be reached. Check the internet connection." });
    }
}
