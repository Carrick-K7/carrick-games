// Optional, player-operated console helper. No network or automatic writes.
// Load this file as a local DevTools snippet on the map selector in each origin.
(() => {
  const keys = [
    'carrick.reality.sz.1',
    'carrick.reality.sg.1',
    'carrick.reality.last',
    'carrick.city.journey.v1',
    'carrick.sg.2',
    'carrick.last',
    'bantian.mix1',
  ];
  function validate(key, value) {
    if (!keys.includes(key) || typeof value !== 'string') throw Error('Unexpected key or value');
    const data = JSON.parse(value);
    const valid = key.endsWith('.last')
      ? ['0', '1'].includes(value)
      : key === 'bantian.mix1'
        ? Number.isFinite(data?.level) && data.level >= 0 && data.level <= 100 && typeof data.muted === 'boolean'
        : Number.isFinite(data?.car?.x) && Number.isFinite(data?.car?.z);
    if (!valid) throw Error('Unexpected save format for ' + key);
  }
  function backup() {
    const data = {};
    for (const key of keys) {
      const value = localStorage.getItem(key);
      if (value === null) continue;
      validate(key, value);
      data[key] = value;
    }
    return JSON.stringify({ format: 'Carrick-Reality-1', data });
  }
  function restore(json) {
    const { format, data } = JSON.parse(json);
    if (format !== 'Carrick-Reality-1' || !data || typeof data !== 'object' || Array.isArray(data))
      throw Error('Invalid backup');
    const entries = Object.entries(data);
    for (const [key, value] of entries) validate(key, value);
    if (keys.some((key) => localStorage.getItem(key) !== null)) throw Error('Destination already has Reality data');
    const written = [];
    try {
      for (const [key, value] of entries) {
        localStorage.setItem(key, value);
        written.push(key);
      }
      return written;
    } catch (error) {
      for (const key of written) if (localStorage.getItem(key) === data[key]) localStorage.removeItem(key);
      throw error;
    }
  }
  globalThis.realityTransfer = { backup, restore };
})();
