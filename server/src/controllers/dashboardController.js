const dashboardService = require('../services/dashboardService');

async function getDashboard(req, res, next) {
  try {
    const summary = await dashboardService.getDashboardSummary(req.user.id);
    res.status(200).json(summary);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
};
