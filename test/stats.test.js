import test from 'node:test';
import assert from 'node:assert/strict';
import { countriesOf } from '../src/stats.js';

const roma = { lat: 41.9, lng: 12.5 };
const firenze = { lat: 43.77, lng: 11.25 };
const canarie = { lat: 28.1, lng: -15.4 };
const madrid = { lat: 40.4, lng: -3.7 };

test('paesi diversi, dal più frequentato, con i territori nel loro Stato', () => {
  assert.deepEqual(countriesOf([canarie, roma, firenze, roma, madrid]), [
    { name: 'Italia', count: 3 },
    { name: 'Spagna', count: 2 },
  ]);
});
test('nessuna sganga, nessun paese', () => assert.deepEqual(countriesOf([]), []));
