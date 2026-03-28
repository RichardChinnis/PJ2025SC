// events.js — Shared event bus for watcher → server communication
const { EventEmitter } = require('events');
module.exports = new EventEmitter();
