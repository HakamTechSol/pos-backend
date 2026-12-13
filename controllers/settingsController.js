const settingsService = require('../services/settingsService');

class SettingsController {
  async getAll(req, res, next) {
    try {
      const settings = await settingsService.getAll();
      res.json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  }

  async update(req, res, next) {
    try {
      const { buffer_time_minutes } = req.body;
      if (buffer_time_minutes !== undefined) {
        const minutes = parseInt(buffer_time_minutes, 10);
        if (isNaN(minutes) || minutes < 0) {
          return res.status(400).json({ success: false, message: 'Buffer time must be a non-negative number' });
        }
        await settingsService.setBufferTime(minutes);
      }
      const settings = await settingsService.getAll();
      res.json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new SettingsController();
