using System.Net;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Orange_Tendering_System;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models;
using Orange_Tendering_System.Models.Entities;

internal static class SourcingManagerDashboardChecks
{
    internal static async Task Run()
    {
        var root = Environment.GetEnvironmentVariable("AUTH_PROJECT_ROOT") ?? throw new InvalidOperationException("AUTH_PROJECT_ROOT required.");
        var database = "OrangeAuthCheck_ManagerDashboard_" + Guid.NewGuid().ToString("N")[..12];
        var connection = $"Server=localhost;Database={database};Trusted_Connection=True;TrustServerCertificate=True";
        Environment.SetEnvironmentVariable("ConnectionStrings__Default Connection", connection);
        var password = "DashboardTest!9" + Guid.NewGuid().ToString("N");
        using var factory = new WebApplicationFactory<WebAppMarker>().WithWebHostBuilder(builder =>
        {
            builder.UseContentRoot(root).UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default Connection"] = connection, ["BootstrapAdmin:Email"] = "",
                ["BootstrapAdmin:Password"] = "", ["DemoData:Enabled"] = "false", ["Logging:LogLevel:Default"] = "Error"
            }));
            builder.ConfigureTestServices(services => services.RemoveAll<IHostedService>());
        });

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();

        async Task<ApplicationUser> CreateUser(string name, string role)
        {
            var email = $"{name}@dashboard.example.test";
            var user = new ApplicationUser { Email = email, UserName = email, FullName = name, IsActive = true, EmailConfirmed = true };
            Check((await users.CreateAsync(user, password)).Succeeded && (await users.AddToRoleAsync(user, role)).Succeeded,
                $"created {name} test account");
            return user;
        }

        async Task<HttpClient> Login(ApplicationUser user)
        {
            var client = factory.CreateClient(new WebApplicationFactoryClientOptions
            {
                BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false
            });
            const string loginPath = "/Identity/Account/Login";
            var loginPage = await client.GetStringAsync(loginPath);
            var token = Regex.Match(loginPage, "name=\"__RequestVerificationToken\"[^>]*value=\"([^\"]+)\"");
            Check(token.Success, "login form includes an antiforgery token");
            using var response = await client.PostAsync(loginPath, new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["Input.Email"] = user.Email!, ["Input.Password"] = password,
                ["__RequestVerificationToken"] = WebUtility.HtmlDecode(token.Groups[1].Value)
            }));
            Check(response.StatusCode == HttpStatusCode.Redirect, $"{user.FullName} signed in");
            return client;
        }

        var manager = await CreateUser("manager", SystemRoles.SourcingManager);
        var otherManager = await CreateUser("other-manager", SystemRoles.SourcingManager);
        var officer = await CreateUser("officer", SystemRoles.SourcingOfficer);
        var department = new Department { Name = "Dashboard checks" };
        var now = DateTime.UtcNow;

        Tender NewTender(string title, TenderStatus status, DateTime createdAt) => new()
        {
            Title = title, Description = "Dashboard fixture", Status = status, CreatedAt = createdAt, CreatedByUser = officer,
            PurchaseRequest = new PurchaseRequest
            {
                Department = department, CreatedByUser = officer, Title = title, Justification = "Dashboard fixture",
                Status = PurchaseRequestStatus.Accepted, CreatedAt = createdAt
            }
        };

        var assigned = NewTender("Assigned manager tender", TenderStatus.OfficerReview, now.AddDays(-1));
        var unassigned = NewTender("Newer unassigned tender", TenderStatus.Bidding, now);
        assigned.CommitteeMembers.Add(new CommitteeMember
        {
            User = manager, CommitteeType = CommitteeType.Evaluation, Responsibility = CommitteeResponsibility.SourcingManager
        });
        var round = new TenderRound { Tender = assigned, RoundNumber = 1, CreatedByUser = officer, CreatedAt = now };

        TenderReport Report(int version, ReportStatus status) => new()
        {
            TenderRound = round, ReportType = ReportType.FullEvaluation, VersionNumber = version, Status = status,
            Content = "Dashboard report fixture", CreatedByUser = officer, CreatedAt = now, SubmittedAt = now
        };

        var signed = Report(1, ReportStatus.Submitted);
        signed.PdfSha256 = new string('a', 64);
        var approved = Report(2, ReportStatus.Accepted);
        approved.ReviewedByUser = manager;
        approved.ReviewedAt = now;
        var rejected = Report(3, ReportStatus.Rejected);
        var returned = Report(4, ReportStatus.Returned);
        var draft = Report(5, ReportStatus.Draft);
        var session = new EvaluationSession
        {
            TenderRound = round, State = SessionState.Finalized, Report = signed,
            StartsAt = now.AddHours(-2), EndsAt = now.AddHours(-1),
            WeightRound = new WeightRound { Tender = assigned, Version = 1 },
            CommitteeRound = new CommitteeRound { TenderRound = round, CommitteeType = CommitteeType.Evaluation, RoundNumber = 1 }
        };
        db.AddRange(unassigned, session, approved, rejected, returned, draft);
        await db.SaveChangesAsync();

        using var managerClient = await Login(manager);
        var awaitingOfficer = await managerClient.GetStringAsync("/SourcingManager");
        Check(CardCount(awaitingOfficer, "pending-reviews", 0), "signed report is excluded while it is with the officer");

        assigned.Status = TenderStatus.ManagerReview;
        await db.SaveChangesAsync();
        var dashboard = await managerClient.GetStringAsync("/SourcingManager");
        Check(CardCount(dashboard, "pending-reviews", 1) && Regex.IsMatch(dashboard, "<strong>4</strong>\\s*<small>Reports</small>"),
            "forwarded report appears in the dashboard and the draft is excluded from the chart total");
        Check(dashboard.Contains($"T-{assigned.Id:0000}") && dashboard.Contains("class=\"is-current\"") &&
            !dashboard.Contains(unassigned.Title), "current stage uses the assigned tender even when an unassigned tender is newer");
        var tenderLink = $"/SourcingManager/Workflow?open={assigned.Id}";
        Check(dashboard.Contains($"href=\"{tenderLink}\"") && (await managerClient.GetStringAsync(tenderLink)).Contains($"data-id=\"{assigned.Id}\""),
            "View Tender opens the assigned tender in the weighted evaluation workspace");
        Check(dashboard.Contains("href=\"/how-it-works\"") && (await managerClient.GetAsync("/how-it-works")).IsSuccessStatusCode,
            "View Process opens the workflow guide");
        Check(dashboard.Contains($"Report #{approved.Id} - Accepted") &&
            dashboard.Contains("href=\"/SourcingManager/ManagerReports/History\"") &&
            (await managerClient.GetAsync("/SourcingManager/ManagerReports/History")).IsSuccessStatusCode,
            "recent decisions are shown and View All opens decision history");
        using var legacy = await managerClient.GetAsync("/SourcingManager/Dashboard");
        Check(legacy.StatusCode == HttpStatusCode.Redirect && legacy.Headers.Location?.ToString() == "/SourcingManager",
            "the older URL redirects to the sourcing manager dashboard");

        foreach (var (card, report) in new[] { ("pending-reviews", signed), ("approved-reports", approved),
                     ("rejected-reports", rejected), ("returned-reports", returned) })
        {
            var link = Regex.Match(dashboard, $"<a\\b(?=[^>]*aria-labelledby=\"manager-{card}\")[^>]*href=\"([^\"]+)\"");
            Check(CardCount(dashboard, card, 1) && link.Success && link.Groups[1].Value.EndsWith($"?status={report.Status}"),
                $"the {card} card counts and links to its report status");
            var filtered = await managerClient.GetStringAsync(link.Groups[1].Value);
            Check(Regex.IsMatch(filtered, $"<option(?=[^>]*value=\"{report.Status}\")(?=[^>]*selected)[^>]*>") &&
                filtered.Contains($"/ManagerReports/Review/{report.Id}\"") && !filtered.Contains($"/ManagerReports/Review/{draft.Id}\""),
                $"the {report.Status} report filter shows the matching report");
        }

        using var otherManagerClient = await Login(otherManager);
        var empty = await otherManagerClient.GetStringAsync("/SourcingManager");
        Check(empty.Contains("No active tender assigned.") && CardCount(empty, "pending-reviews", 0),
            "another manager cannot see the assigned tender or count its signed report");
        var otherPending = await otherManagerClient.GetStringAsync("/SourcingManager/ManagerReports?status=Submitted");
        Check(otherPending.Contains("No evaluation reports found."), "another manager's pending list excludes the signed report");
        Console.WriteLine("Sourcing Manager dashboard checks passed in " + database + ".");
    }

    private static bool CardCount(string html, string key, int count) =>
        Regex.IsMatch(html, $"id=\"manager-{key}\">\\s*<strong>{count}</strong>");

    private static void Check(bool condition, string description)
    {
        if (!condition) throw new InvalidOperationException("FAILED: " + description);
        Console.WriteLine("PASS " + description);
    }
}
