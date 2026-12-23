import test from 'node:test';
import assert from 'node:assert/strict';
import { parseList, placeName, ratingFromNote, toSql } from '../scripts/google-list.js';

test('voto dalle note', () => {
  assert.equal(ratingFromNote('Bello 8/10'), 8);
  assert.equal(ratingFromNote('aria fresca, 9,5/10'), 9.5);
  assert.equal(ratingFromNote('7.5/10 casa'), 7.5);
  assert.equal(ratingFromNote('Location 9/10, comfort 10/10'), null);
  assert.equal(ratingFromNote('il 3/10/2024'), null);
  assert.equal(ratingFromNote('niente voto'), null);
  assert.equal(ratingFromNote('11/10'), null);
});
test('nome del posto', () => {
  assert.equal(placeName('Bar', 'x'), 'Bar');
  assert.equal(placeName('Dropped pin', 'Nearby Address: Museo, Via Po, 1'), 'Vicino a Museo');
  assert.equal(placeName('', '1.0,2.0'), 'Punto sulla mappa');
});
test('dalla risposta di Google al SQL', () => {
  const entry = [null, [null, null, '', null, '', [null, null, 45, 9]], "L'Osteria", "c'è 6/10", null, null, null, [], null, [1735687800, 5e6], null, null, ['Pippo', '', '42']];
  const rows = parseList(`)]}'\n${JSON.stringify([[0, 0, 0, 0, 0, 0, 0, 0, [entry]]])}`);
  assert.equal(rows[0].visited_on, '2025-01-01'); // 23:30 UTC, già il giorno dopo a Roma
  assert.match(toSql(rows), /\(null, '42\|1735687800\|5000000\|45\|9', 'Pippo', 'L''Osteria', 45, 9, 6, 'c''è 6\/10', '2025-01-01', '2024-12-31T23:30:00\.005Z'\)/);
});
