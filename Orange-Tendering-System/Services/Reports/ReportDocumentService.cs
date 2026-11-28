using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models.Entities;

namespace Orange_Tendering_System.Services.Reports;

public class ReportDocumentService(
    ApplicationDbContext db,
    OrangeReportRenderer renderer,
    ReportCryptography crypto,
    DocumentWatermarkService watermarks)
{
    internal const string SubmittedEvaluation = "SubmittedEvaluation";

    private const string DefaultExplanation =
        "Review the recommendation, source observations and audit record.";

    // [PDF] جهّز التقرير واحفظ صورة ثابتة من بياناته وبصمة ملفه.
    public async Task Prepare(TenderReport report, EvaluationSession session)
    {
        TenderWorkflowService.Require(
            report.PdfContent == null && report.SubmittedAt == null,
            "A frozen document is never overwritten. Create a new report version.");

        var inputs = await Inputs(report, session);
        var history = await LoadHistory(report, session);

        report.SourceSha256 = Fingerprint(inputs);
        report.SnapshotJson = JsonSerializer.Serialize(new FrozenReport(inputs, history));
        report.SnapshotSha256 = ReportCryptography.Hash(report.SnapshotJson);

        var pdf = renderer.Render(new(inputs, history));

        report.PdfContent = pdf.Bytes;
        report.PdfSha256 = ReportCryptography.Hash(pdf.Bytes);
        report.SignaturePageIndex = pdf.SignaturePageIndex;
        report.TemplateVersion = OrangeReportRenderer.TemplateVersion;
    }

    // [VERIFY] تأكّد من سلامة الملف والبيانات والتواقيع المسجّلة.
    public async Task AssertIntegrity(TenderReport report, EvaluationSession session)
    {
        bool validPdf = report.PdfContent != null &&
            report.PdfSha256 == ReportCryptography.Hash(report.PdfContent);

        bool validSnapshot = report.SnapshotJson != null &&
            report.SnapshotSha256 == ReportCryptography.Hash(report.SnapshotJson);

        TenderWorkflowService.Require(
            validPdf && validSnapshot,
            "Document tampering or missing generated PDF detected. Signing, forwarding and download are blocked.");

        var currentInputs = await Inputs(report, session);

        TenderWorkflowService.Require(
            report.SourceSha256 == Fingerprint(currentInputs),
            "Verified source records changed after report generation. A controlled new version is required.");

        var signatures = await db.Set<ReportSignature>()
            .Where(signature => signature.TenderReportId == report.Id)
            .ToListAsync();

        TenderWorkflowService.Require(
            signatures.All(signature => ReportCryptography.Verify(signature, report)),
            "A signature receipt failed document-hash or cryptographic verification.");
    }

    // [SIGN] سجّل اعتماد المستخدم بعد ما يراجع نسخة التقرير الحالية.
    public async Task<bool> Sign(
        TenderReport report,
        EvaluationSession session,
        ApplicationUser actor,
        ReportSigningStage stage,
        string role,
        string slot,
        string decision,
        string? expectedHash,
        bool confirmed,
        DateTime now,
        byte[]? signatureImage = null)
    {
        bool matchesPdf = !string.IsNullOrWhiteSpace(expectedHash) &&
            expectedHash == report.PdfSha256;

        bool currentVersion = report.SupersededAt == null &&
            report.Status is not (ReportStatus.Returned or ReportStatus.Rejected);

        TenderWorkflowService.Require(
            confirmed && matchesPdf && currentVersion,
            "Open and review the current generated PDF, confirm signing, and submit its exact hash. Obsolete versions cannot be signed.");

        await AssertIntegrity(report, session);

        var existingSignature = await db.Set<ReportSignature>()
            .SingleOrDefaultAsync(signature =>
                signature.TenderReportId == report.Id &&
                signature.Stage == stage &&
                signature.UserId == actor.Id);

        if (existingSignature != null)
        {
            bool sameSignature = existingSignature.Decision == decision &&
                existingSignature.DocumentHash == expectedHash &&
                existingSignature.InvalidatedAt == null;

            TenderWorkflowService.Require(
                sameSignature,
                "A different or obsolete signing action already exists.");

            return false;
        }

        bool viewedPdf = await db.AuditLogs.AnyAsync(log =>
            log.EntityName == "TenderReport" &&
            log.EntityId == report.Id.ToString() &&
            log.UserId == actor.Id &&
            log.Action == "ProtectedReportViewed" &&
            log.NewValues != null &&
            log.NewValues.Contains(expectedHash!));

        TenderWorkflowService.Require(
            viewedPdf,
            "Review the generated PDF before signing your assigned section.");

        RecordReceipt(report, actor, stage, role, slot, decision, now, signatureImage);
        return true;
    }

    // [EVALUATION] اربط التوقيع اللي انحفظ مع الدرجات بنسخة التقرير.
    internal void RecordEvaluationSubmission(
        TenderReport report,
        CommitteeMember member,
        EvaluationParticipation participation)
    {
        bool hasSignedEvaluation = participation.CommitteeMemberId == member.Id &&
            participation.SubmittedAt != null &&
            participation.SignedAt != null &&
            participation.SignatureImage != null;

        bool reportIsReady = report.PdfSha256 != null && report.SnapshotSha256 != null;

        TenderWorkflowService.Require(
            hasSignedEvaluation && reportIsReady,
            "A signed final evaluation and generated report are required.");

        string role = member.Responsibility == CommitteeResponsibility.SourcingManager
            ? Models.SystemRoles.SourcingManager
            : Models.SystemRoles.EvaluationCommittee;

        RecordReceipt(
            report,
            member.User,
            ReportSigningStage.Evaluation,
            role,
            member.Responsibility!.ToString()!,
            SubmittedEvaluation,
            participation.SignedAt!.Value,
            participation.SignatureImage);
    }

    // [RECEIPT] جهّز سجل التوقيع وسجّل العملية في سجل التدقيق.
    private void RecordReceipt(
        TenderReport report,
        ApplicationUser actor,
        ReportSigningStage stage,
        string role,
        string slot,
        string decision,
        DateTime now,
        byte[]? signatureImage)
    {
        var signature = new ReportSignature
        {
            TenderReportId = report.Id,
            UserId = actor.Id,
            SignerName = Name(actor),
            Role = role,
            Stage = stage,
            Slot = slot,
            Decision = decision,
            SignedAt = now,
            DocumentHash = report.PdfSha256!,
            SnapshotHash = report.SnapshotSha256!,
            SignatureImage = signatureImage
        };

        crypto.Sign(signature, report.VersionNumber);
        db.Add(signature);

        db.AuditLogs.Add(new AuditLog
        {
            UserId = actor.Id,
            EntityName = "TenderReport",
            EntityId = report.Id.ToString(),
            Action = "ReportVersionSigned",
            CreatedAt = now,
            NewValues = JsonSerializer.Serialize(new
            {
                report.Id,
                report.VersionNumber,
                signature.DocumentHash,
                signature.SnapshotHash,
                stage,
                role,
                slot,
                decision,
                signature.Method,
                signature.CertificateThumbprint
            })
        });
    }

    // [COMMITTEE] افحص التواقيع المطلوبة قبل تمرير التقرير.
    public async Task RequireCommitteeSignatures(TenderReport report, EvaluationSession session)
    {
        await AssertIntegrity(report, session);

        var receipts = await db.Set<ReportSignature>()
            .Where(signature => signature.TenderReportId == report.Id &&
                signature.InvalidatedAt == null)
            .ToListAsync();

        bool trustedCertificates = receipts
            .Where(signature => signature.Method == SignatureMethod.CertificateCms)
            .All(ReportCryptography.CertificateTrustValid);

        TenderWorkflowService.Require(
            trustedCertificates,
            "Current certificate trust/revocation validation failed. Historical receipts remain viewable, but further approval is blocked.");

        if (session.AiAnalysisId == null)
        {
            return;
        }

        var signatures = await db.Set<ReportSignature>()
            .Where(signature => signature.TenderReportId == report.Id &&
                signature.Stage == ReportSigningStage.Evaluation &&
                signature.InvalidatedAt == null &&
                (signature.Decision == "Approve" || signature.Decision == SubmittedEvaluation))
            .ToListAsync();

        var memberIds = await db.CommitteeMembers
            .Where(member => member.TenderId == session.TenderRound.TenderId &&
                member.CommitteeType == CommitteeType.Evaluation)
            .Select(member => member.UserId)
            .ToListAsync();

        bool hasRequiredSignatures = signatures.Count == 4 &&
            memberIds.Count == 4 &&
            signatures.All(signature => memberIds.Contains(signature.UserId));

        TenderWorkflowService.Require(
            hasRequiredSignatures,
            "All four current-version committee signatures are required before forwarding or subsequent approval.");
    }

    // [VERSION] علّم النسخة القديمة وتواقيعها بأنها استُبدلت.
    public async Task Invalidate(TenderReport old, int nextVersion, DateTime now)
    {
        old.SupersededAt = now;

        var signatures = await db.Set<ReportSignature>()
            .Where(signature => signature.TenderReportId == old.Id &&
                signature.InvalidatedAt == null)
            .ToListAsync();

        foreach (var signature in signatures)
        {
            signature.InvalidatedAt = now;
            signature.InvalidationReason =
                $"Superseded by report version {nextVersion}; historical cryptographic receipt retained.";
        }
    }

    // [COPY] اعمل نسخة عرض شخصية عليها علامة مائية.
    public async Task<byte[]> AccessCopy(
        TenderReport report,
        EvaluationSession session,
        ApplicationUser actor,
        DateTime now)
    {
        await AssertIntegrity(report, session);

        var signatures = await db.Set<ReportSignature>()
            .Where(signature => signature.TenderReportId == report.Id)
            .OrderBy(signature => signature.Id)
            .ToListAsync();

        string identity = Name(actor);
        if (identity.Length > 30)
        {
            identity = identity[..30] + "...";
        }

        string login = actor.UserName ?? "";
        if (login.Length > 40)
        {
            login = login[..40] + "...";
        }

        bool? topRequired = null;

        if (session.FinalApprovalPolicyJson != null)
        {
            var policy = JsonSerializer.Deserialize<TenderApprovalPolicy>(
                session.FinalApprovalPolicyJson)!;

            var tender = await db.Tenders
                .SingleAsync(item => item.Id == session.TenderRound.TenderId);

            topRequired = policy.TopCommitteeRequirement switch
            {
                "None" => false,
                "All" => true,
                _ when tender.Currency == policy.ThresholdCurrency =>
                    tender.IsCritical || tender.EstimatedValue >= policy.HighValueThreshold,
                _ => null
            };
        }

        string userHash = ReportCryptography.Hash(actor.Id)[..16];
        string label = $"{identity} | {login} | User {userHash}";

        var copy = renderer.AccessCopy(report, signatures, label, now, topRequired);

        var stamp = new WatermarkStamp(
            await watermarks.IdentityAsync(actor.Id),
            now,
            TenderPassportService.Reference(session.TenderRound.TenderId),
            $"Report v{report.VersionNumber:00}",
            "Accessed");

        return watermarks.Apply(copy, stamp, underlay: true).Bytes;
    }

    // [INPUTS] حمّل بيانات العطاء وأعد حساب ترتيب العروض.
    private async Task<ReportInputs> Inputs(TenderReport report, EvaluationSession session)
    {
        var tender = await db.Tenders
            .Include(item => item.Items)
            .SingleAsync(item => item.Id == session.TenderRound.TenderId);

        var weights = session.WeightRound;
        bool financialOnly = session.AiAnalysisId == null;

        bool validWeights = weights.State == WeightState.Approved &&
            weights.ApprovedFinancial + weights.ApprovedTechnical == 100m;

        bool evaluationComplete = financialOnly
            ? weights.ApprovedFinancial == 100m
            : session.Submissions.Count == 4;

        TenderWorkflowService.Require(
            validWeights && evaluationComplete,
            "Only complete evaluations with approved locked weights can generate a report.");

        var committee = await db.CommitteeMembers
            .Include(member => member.User)
            .Where(member => member.TenderId == tender.Id &&
                member.CommitteeType == CommitteeType.Evaluation)
            .OrderBy(member => member.Responsibility)
            .ToListAsync();

        bool validCommittee = financialOnly
            ? committee.Count == 0
            : committee.Count == 4 && committee.All(member => member.Responsibility != null);

        TenderWorkflowService.Require(
            validCommittee,
            "Four assigned evaluation members are required.");

        var bids = await db.Bids
            .Include(bid => bid.Items)
                .ThenInclude(item => item.TenderItem)
            .Include(bid => bid.Documents)
            .Include(bid => bid.TenderInvitation)
                .ThenInclude(invitation => invitation.Supplier)
            .Where(bid => bid.TenderInvitation.TenderRoundId == session.TenderRoundId &&
                bid.Status == BidStatus.Submitted)
            .OrderBy(bid => bid.Id)
            .ToListAsync();

        var scores = await db.EvaluationScores
            .Include(score => score.EvaluationCriterion)
            .Where(score => score.EvaluationCriterion.CommitteeRoundId == session.CommitteeRoundId)
            .ToListAsync();

        var memberScores = new List<ReportMemberScore>();

        foreach (var eligibleBid in session.EligibleBids.OrderBy(bid => bid.BidId))
        {
            bool compliant = bids.Any(bid => bid.Id == eligibleBid.BidId &&
                bid.ComplianceStatus == ComplianceStatus.Compliant);

            TenderWorkflowService.Require(
                compliant,
                "A ranked offer is no longer compliant. An authorized resolution procedure is required.");

            foreach (var member in committee)
            {
                var pair = scores.Where(score => score.BidId == eligibleBid.BidId &&
                    score.CommitteeMemberId == member.Id).ToArray();

                TenderWorkflowService.Require(
                    pair.Length == 2,
                    "Both original scores from every committee member are required.");

                var financial = pair.Single(score =>
                    score.EvaluationCriterion.Type == CriterionType.Financial);

                var technical = pair.Single(score =>
                    score.EvaluationCriterion.Type == CriterionType.Technical);

                decimal weighted = WeightedCalculation.Member(
                    financial.Score,
                    technical.Score,
                    weights.ApprovedFinancial!.Value,
                    weights.ApprovedTechnical!.Value);

                string comments = string.Join("\n", pair
                    .OrderBy(score => score.EvaluationCriterion.Type)
                    .Select(score => score.Comment)
                    .Distinct());

                memberScores.Add(new ReportMemberScore(
                    eligibleBid.BidId,
                    member.Id,
                    financial.Score,
                    technical.Score,
                    weighted,
                    comments + TechnicalObservations(technical.TechnicalBreakdownJson)));
            }
        }

        var ranking = financialOnly
            ? TenderWorkflowService.RankPrices(
                bids.Where(bid => session.EligibleBids.Any(eligible => eligible.BidId == bid.Id)))
            : WeightedCalculation.Rank(memberScores.GroupBy(score => score.BidId)
                .Select(group => (group.Key, WeightedCalculation.Final(
                    group.Select(score => score.Weighted)))));

        var storedRanking =
            JsonSerializer.Deserialize<List<RankedBid>>(report.RankingSnapshotJson ?? "[]") ?? [];

        TenderWorkflowService.Require(
            ranking.OrderBy(bid => bid.BidId).SequenceEqual(storedRanking.OrderBy(bid => bid.BidId)),
            "Recalculated results differ from the approved original inputs. A score-revision policy is required; no score was overwritten.");

        var analysis = financialOnly
            ? null
            : await db.Set<AiAnalysis>().SingleAsync(item => item.Id == session.AiAnalysisId);

        var tenderItems = tender.Items.OrderBy(item => item.Id)
            .Select(item => new[]
            {
                item.Name,
                N(item.Quantity) + " " + item.Unit,
                item.Specifications ?? ""
            })
            .ToArray();

        var seats = committee.Select(member => new ReportSeat(
            member.Id, member.UserId, Name(member.User), member.Responsibility!.ToString()!))
            .ToList();

        return new ReportInputs(
            report.Id,
            report.VersionNumber,
            tender.Id,
            tender.Title,
            tender.Description,
            tender.PurchaseRequestId,
            Utc(report.CreatedAt),
            weights.RequirementsJson,
            tenderItems,
            weights.Version,
            weights.ApprovedFinancial!.Value,
            weights.ApprovedTechnical!.Value,
            weights.ApprovedByUserId!,
            Utc(weights.ApprovedAt!.Value),
            seats,
            bids.Select(ToReportBid).ToList(),
            memberScores,
            ranking,
            analysis?.Model ?? "Financial-only comparison",
            analysis?.Findings ?? "No findings",
            analysis?.EvidenceJson ?? "",
            Explanation(report.Content),
            ReportCryptography.Hash(report.Content));
    }

    private static ReportBid ToReportBid(Bid bid)
    {
        var items = bid.Items.OrderBy(item => item.TenderItemId)
            .Select(item => new[]
            {
                item.TenderItem.Name,
                N(item.Quantity),
                N(item.UnitPrice) + " " + bid.CurrencyCode,
                item.OfferedSpecifications ?? ""
            })
            .ToArray();

        var documents = bid.Documents.OrderBy(document => document.Id)
            .Select(document => $"Document #{document.Id}: {document.FileName} ({document.SizeBytes} bytes)")
            .ToArray();

        return new ReportBid(
            bid.Id,
            bid.TenderInvitation.Supplier.CompanyName,
            bid.TenderInvitation.SupplierId,
            bid.CurrencyCode,
            TenderWorkflowService.TotalOfferPrice(bid),
            bid.TechnicalProposal ?? "",
            bid.DeliveryDays,
            bid.PaymentTerms ?? "",
            bid.ComplianceStatus.ToString(),
            bid.ComplianceNotes ?? "",
            bid.MissingRequirements ?? "",
            items,
            documents,
            [
                ["Shipping", N(bid.ShippingCost)],
                ["Installation", N(bid.InstallationCost)],
                ["Maintenance", N(bid.MaintenanceCost)],
                ["Tax", N(bid.TaxAmount)],
                ["Other", N(bid.OtherCost)]
            ],
            bid.RevisionNumber,
            bid.SubmittedAt.HasValue ? Utc(bid.SubmittedAt.Value) : "Not recorded",
            bid.ValidUntil.HasValue ? Utc(bid.ValidUntil.Value) : "Not provided");
    }

    // [HISTORY] جهّز سجل الأوزان ونسخ التقرير والإرجاعات.
    private async Task<string[][]> LoadHistory(TenderReport report, EvaluationSession session)
    {
        var priorReports = await db.TenderReports.AsNoTracking()
            .Where(item => item.TenderRoundId == report.TenderRoundId && item.Id != report.Id)
            .OrderBy(item => item.VersionNumber)
            .Select(item => new
            {
                item.VersionNumber,
                item.Status,
                item.ReviewComment,
                item.ReviewedByUserId,
                item.ReviewedAt
            })
            .ToListAsync();

        var revisions = await db.Set<ReportRevision>().AsNoTracking()
            .Where(item => item.TenderReport.TenderRoundId == report.TenderRoundId)
            .OrderBy(item => item.Id)
            .ToListAsync();

        var weights = session.WeightRound;
        string generatedFrom = session.AiAnalysisId == null
            ? "Generated from compliant offer totals"
            : "Generated from all four completed member evaluations";

        var history = new List<string[]>
{
    new string[]
    {
        "Weight approval v" + weights.Version,
        "Approved and locked",
        weights.ApprovedByUserId + " " + Utc(weights.ApprovedAt!.Value)
    },
    new string[]
    {
        "Report v" + report.VersionNumber,
        generatedFrom,
        report.CreatedByUserId + " " + Utc(report.CreatedAt)
    }
};
        foreach (var prior in priorReports)
        {
            string reviewedAt = prior.ReviewedAt.HasValue ? Utc(prior.ReviewedAt.Value) : "";

            history.Add(
            [
                "Version " + prior.VersionNumber,
                prior.Status + ": " + prior.ReviewComment,
                (prior.ReviewedByUserId ?? "") + " " + reviewedAt
            ]);
        }

        foreach (var revision in revisions)
        {
            history.Add(
            [
                revision.SourceStage + " -> " + revision.TargetStage,
                revision.Feedback + " Required action: " + revision.RequiredAction,
                revision.ReturningUserId + " " + Utc(revision.RequestedAt)
            ]);
        }

        return history.ToArray();
    }

    public static string Explanation(string content, int depth = 0)
    {
        if (depth > 20)
        {
            return "Earlier narrative is preserved in the previous report versions.";
        }

        try
        {
            using var document = JsonDocument.Parse(content);
            var root = document.RootElement;

            if (root.ValueKind != JsonValueKind.Object)
            {
                return DefaultExplanation;
            }

            if (root.TryGetProperty("TextualCorrection", out var correction))
            {
                string original = "";

                if (root.TryGetProperty("Justification", out var basis))
                {
                    original = basis.GetString() ?? "";
                }
                else if (root.TryGetProperty("OriginalReport", out var previous))
                {
                    original = Explanation(previous.GetString() ?? "", depth + 1);
                }

                return original + "\nRevision clarification: " + correction.GetString();
            }

            if (root.TryGetProperty("Justification", out var justification))
            {
                return justification.GetString() ?? "";
            }
        }
        catch (JsonException)
        {
            return DefaultExplanation;
        }

        return DefaultExplanation;
    }

    private static string Fingerprint(ReportInputs inputs)
    {
        // أسماء العرض بتضل محفوظة بالـPDF والـSnapshot.
        var data = inputs with
        {
            Committee = inputs.Committee.Select(member => member with { Name = "" }).ToList(),
            Bids = inputs.Bids.Select(bid => bid with { Supplier = "" }).ToList()
        };

        return ReportCryptography.Hash(ReportCanonicalJson.Serialize(data));
    }

    private static string TechnicalObservations(string? breakdown)
    {
        if (breakdown == null)
        {
            return "";
        }

        var scores = JsonSerializer.Deserialize<TechnicalCriterionScore[]>(breakdown) ?? [];

        return "\n" + string.Join("\n", scores.Select(score =>
            $"{score.Name} ({N(score.Weight)}% of technical): {N(score.Score)}/100"));
    }

    private static string Utc(DateTime date)
    {
        return DateTime.SpecifyKind(date, DateTimeKind.Utc).ToString("O");
    }

    private static string N(decimal number)
    {
        return number.ToString("0.##############", CultureInfo.InvariantCulture);
    }

    private static string Name(ApplicationUser user)
    {
        return string.IsNullOrWhiteSpace(user.FullName)
            ? user.UserName ?? user.Id
            : user.FullName;
    }
}