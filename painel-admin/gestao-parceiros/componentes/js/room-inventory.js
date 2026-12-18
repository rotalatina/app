(function (global) {
  'use strict';

  var resolved = new Map();
  var uploads = new WeakMap();
  var previews = new WeakMap();

  function reference(photo) {
    return typeof photo === 'string' ? photo : photo && (photo.path || photo.url || photo.name);
  }

  function imageUrl(client, registrationId, photo) {
    if (photo instanceof Blob) {
      if (!previews.has(photo)) previews.set(photo, URL.createObjectURL(photo));
      return previews.get(photo);
    }
    var path = reference(photo);
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return new URL(path).href.replace(/"/g, '%22');
    if (!path.includes('/')) path = resolved.get(registrationId + '/' + path);
    if (!path || !client) return '';
    return client.storage.from('event-media').getPublicUrl(path).data.publicUrl.replace(/"/g, '%22');
  }

  async function resolveLegacy(client, registrationId, rooms) {
    var names = new Set();
    rooms.forEach(function (room) {
      [room].concat(room.physical_units || []).forEach(function (item) {
        (item.photos || []).map(reference).forEach(function (name) {
          if (name && !name.includes('/')) names.add(name);
        });
      });
    });
    var folder = 'estabelecimentos/' + registrationId;
    await Promise.all(Array.from(names, async function (name) {
      var res = await client.storage.from('event-media').list(folder, { search: name, limit: 100 });
      if (res.error || !res.data) return;
      var exact = res.data.find(function (item) { return item.name === name; });
      var candidates = res.data.filter(function (item) { return item.name.replace(/^\d+_/, '') === name; });
      var match = exact || (candidates.length === 1 && candidates[0]);
      if (match) resolved.set(registrationId + '/' + name, folder + '/' + match.name);
    }));
  }

  async function savePhotos(client, registrationId, photos) {
    var result = [];
    for (var photo of photos || []) {
      if (!(photo instanceof File)) {
        result.push(photo);
        continue;
      }
      if (!uploads.has(photo)) {
        var path = 'estabelecimentos/' + registrationId + '/' + crypto.randomUUID() + '_' + photo.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        var res = await client.storage.from('event-media').upload(path, photo, { contentType: photo.type, upsert: false });
        if (res.error) throw new Error('Foto ' + photo.name + ': ' + res.error.message);
        uploads.set(photo, res.data.path);
      }
      result.push(uploads.get(photo));
    }
    return result;
  }

  function normalizeUnitRecord(u) {
    if (!u || typeof u !== 'object') return u;
    var canonicalId = u.canonical_unit_id || u.id || null;
    var label = u.unit_label || u.label || u.name || '';
    var code = u.unit_code || u.code || '';
    var st = u.unit_status || u.status || 'active';
    return Object.assign({}, u, {
      id: u.id || canonicalId,
      canonical_unit_id: canonicalId,
      label: u.label || label,
      unit_label: u.unit_label || label,
      name: u.name || label,
      code: u.code || code,
      unit_code: u.unit_code || code,
      status: u.status || st,
      unit_status: u.unit_status || st
    });
  }

  function matchUnit(unit, candidates) {
    if (!unit || !Array.isArray(candidates) || !candidates.length) return undefined;
    var unitCanon = unit.canonical_unit_id || unit.id || null;
    if (unitCanon) {
      var byId = candidates.find(function (u) {
        return (u.canonical_unit_id || u.id) === unitCanon;
      });
      if (byId) return byId;
    }
    var unitName = String(unit.name || unit.unit_label || unit.label || '').trim().toLowerCase();
    if (unitName) {
      var byName = candidates.find(function (u) {
        return String(u.unit_label || u.label || u.name || '').trim().toLowerCase() === unitName;
      });
      if (byName) return byName;
    }
    var unitCode = String(unit.unit_code || unit.code || '').trim();
    if (unitCode) {
      return candidates.find(function (u) {
        return String(u.unit_code || u.code || '').trim() === unitCode;
      });
    }
    return undefined;
  }

  function mergeRooms(owners, saved, units) {
    var remaining = Array.isArray(saved) ? saved.slice() : [];
    var normalizedUnits = (Array.isArray(units) ? units : []).map(normalizeUnitRecord);
    var result = (Array.isArray(owners) ? owners : []).map(function (owner) {
      var idx = remaining.findIndex(function (room) {
        if (room.id && owner.id && room.id === owner.id) return true;
        if (room.catalog_room_id && owner.catalog_room_id && room.catalog_room_id === owner.catalog_room_id) return true;
        return String(room.name || '').trim().toLowerCase() === String(owner.name || '').trim().toLowerCase();
      });
      var original = idx < 0 ? {} : remaining.splice(idx, 1)[0];
      var room = Object.assign({}, original, owner);
      var available = normalizedUnits.filter(function (u) { return u.room_id && owner.catalog_room_id && u.room_id === owner.catalog_room_id; });
      room.physical_units = (Array.isArray(original.physical_units) ? original.physical_units : []).map(function (item) {
        var u = matchUnit(item, available);
        if (!u) return item;
        available.splice(available.indexOf(u), 1);
        var mergedPhotos = (Array.isArray(item.photos) && item.photos.length > 0)
          ? item.photos
          : (Array.isArray(u.photos) ? u.photos : []);
        return Object.assign({}, item, {
          canonical_unit_id: u.canonical_unit_id,
          name: item.name || u.unit_label || u.label,
          status: u.unit_status || item.status || 'active',
          unit_code: u.unit_code || item.unit_code,
          photos: mergedPhotos,
          has_active_reservation: u.has_active_reservation === true,
          awaiting_settlement: u.awaiting_settlement === true,
          room_has_active_reservation: u.room_has_active_reservation === true,
          event_block: u.event_block || null,
          is_temporarily_blocked: u.is_temporarily_blocked === true
        });
      });
      available.forEach(function (u) {
        room.physical_units.push({
          canonical_unit_id: u.canonical_unit_id,
          name: u.unit_label || u.label || u.name,
          unit_code: u.unit_code || u.code,
          status: u.unit_status || u.status || 'active',
          photos: Array.isArray(u.photos) ? u.photos : [],
          has_active_reservation: u.has_active_reservation === true,
          awaiting_settlement: u.awaiting_settlement === true,
          room_has_active_reservation: u.room_has_active_reservation === true,
          event_block: u.event_block || null,
          is_temporarily_blocked: u.is_temporarily_blocked === true
        });
      });
      return room;
    });
    // Tipo removido (fora de owner_rooms) nao ressuscita pelo JSON
    // salvo do cadastro; rascunho sem id canonico continua.
    var kept = remaining.filter(function (room) {
      return !(room && (room.id || room.catalog_room_id));
    });
    return result.concat(kept);
  }

  global.GPRoomInventory = { imageUrl: imageUrl, resolveLegacy: resolveLegacy, savePhotos: savePhotos, mergeRooms: mergeRooms, matchUnit: matchUnit, normalizeUnitRecord: normalizeUnitRecord };
})(typeof window !== 'undefined' ? window : globalThis);
