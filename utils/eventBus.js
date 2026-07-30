const EventEmitter = require('events');

class EventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
  }

  async emitAsync(event, ...args) {
    const listeners = this.listeners(event);
    const promises = listeners.map((listener) => {
      try {
        return Promise.resolve(listener(...args));
      } catch (err) {
        console.error(`EventBus error in listener for ${event}:`, err);
        return Promise.resolve();
      }
    });
    await Promise.all(promises);
  }
}

module.exports = new EventBus();
