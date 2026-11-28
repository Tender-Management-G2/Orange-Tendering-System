// ORANGE TENDER MANAGEMENT SYSTEM
// Owner: Haya
// Module: Sourcing Manager Review
// Purpose: MVC endpoints for the Dashboard pages of the Sourcing Manager workspace.
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Orange_Tendering_System.Models;

namespace Orange_Tendering_System.Areas.SourcingManager.Controllers
{
    [Area("SourcingManager")]
    [Authorize(Roles = SystemRoles.SourcingManager)]
    public class DashboardController : Controller
    {
        // Preserve bookmarks to the older dashboard address.
        public IActionResult Index() => RedirectToAction(nameof(ManagerDashboardController.Index), "ManagerDashboard");
    }
}
