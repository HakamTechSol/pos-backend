const { Setting } = require('../models');

class SettingsService {
  async get(key) {
    const setting = await Setting.findOne({ where: { key } });
    return setting ? setting.value : null;
  }

  async set(key, value) {
    const [setting] = await Setting.upsert({
      key,
      value: String(value)
    });
    return setting;
  }

  async getAll() {
    const settings = await Setting.findAll();
    const map = {};
    for (const s of settings) {
      map[s.key] = s.value;
    }
    return map;
  }

  async getBufferTime() {
    const val = await this.get('buffer_time_minutes');
    return val ? parseInt(val, 10) : 0;
  }

  async setBufferTime(minutes) {
    return this.set('buffer_time_minutes', minutes);
  }
}

module.exports = new SettingsService();
