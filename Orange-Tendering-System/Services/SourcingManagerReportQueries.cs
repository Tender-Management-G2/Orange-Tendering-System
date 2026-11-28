using Orange_Tendering_System.Data;
using Orange_Tendering_System.Models.Entities;

namespace Orange_Tendering_System.Services;

internal static class SourcingManagerReportQueries
{
    internal static IQueryable<TenderReport> ForReviewList(ApplicationDbContext db, string? managerId) =>
        db.TenderReports.Where(report =>
            report.ReportType == ReportType.FullEvaluation && report.Status != ReportStatus.Draft &&
            // Legacy reports enter the manager queue when submitted. Signed reports are
            // submitted to the officer first and reach the assigned manager after forwarding.
            (string.IsNullOrWhiteSpace(report.PdfSha256) ||
             (report.TenderRound.Tender.CommitteeMembers.Any(member =>
                  member.UserId == managerId && member.CommitteeType == CommitteeType.Evaluation &&
                  member.Responsibility == CommitteeResponsibility.SourcingManager) &&
              (report.Status != ReportStatus.Submitted ||
               (report.TenderRound.Tender.Status == TenderStatus.ManagerReview &&
                report.ReviewedAt == null && report.SupersededAt == null &&
                !report.TenderRound.Tender.Rounds.Any(round => round.RoundNumber > report.TenderRound.RoundNumber) &&
                db.Set<EvaluationSession>().Any(session =>
                    session.ReportId == report.Id && session.State == SessionState.Finalized))))));
}
