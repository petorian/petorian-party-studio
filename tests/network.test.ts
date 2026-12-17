import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectNetworks, escapeHtml } from '../src/server/network.js';
import type { NetworkInterfaceInfo } from 'node:os';
test('netwerkdetectie filtert loopback, IPv6 en ongeldige adressen', () => {
  const entry = (address:string, family='IPv4', internal=false) => ({address,family,internal}) as NetworkInterfaceInfo;
  assert.deepEqual(detectNetworks({TestWifi:[entry('192.0.2.2'),entry('::1','IPv6'),entry('127.0.0.1','IPv4',true),entry('bad')],Ethernet:[entry('198.51.100.2')],empty:undefined}), [{name:'TestWifi',address:'192.0.2.2'},{name:'Ethernet',address:'198.51.100.2'}]);
  assert.deepEqual(detectNetworks({}), []);
});
test('interfacenamen worden veilig als HTML weergegeven', () => {
  assert.equal(escapeHtml('<a "x">&'), '&lt;a &quot;x&quot;&gt;&amp;');
});
