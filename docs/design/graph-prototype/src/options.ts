import type { Scene } from './scene';
import * as processes from './views/processes';
import * as network from './views/network';
import * as data from './views/data';
import * as infra from './views/infra';
import * as plan from './views/plan';
import Matrix from './views/Matrix.svelte';
export interface Option { view: string; key: string; label: string; build: () => Scene; fit?: 'fit' | 'width' | number; custom?: any }
export const options: Option[] = [
  { view: 'Process landscape', key: 'processes-lanes', label: 'A · Swimlanes by business area', build: processes.lanes, fit: 'fit' },
  { view: 'Process landscape', key: 'processes-chain', label: 'B · Process map (value chain)', build: processes.valueChain },
  { view: 'Process landscape', key: 'processes-focus', label: 'C · One process in focus', build: () => processes.focus('Dispatch') },
  { view: 'Network topology', key: 'network-tiers', label: 'A · Tiers top-down, faceplates', build: network.tiered },
  { view: 'Network topology', key: 'network-racks', label: 'B · Racks, cables and power', build: network.racks },
  { view: 'Network topology', key: 'network-vlan', label: 'C · Left to right, one VLAN traced', build: () => network.vlanFlow('HAM-SRV') },
  { view: 'Application and data flow', key: 'data-systems', label: 'A · Left to right, systems as frames', build: () => data.systems() },
  { view: 'Application and data flow', key: 'data-lanes', label: 'B · One lane per data category', build: data.lanes },
  { view: 'Application and data flow', key: 'data-trace', label: 'C · One data category traced', build: () => data.systems('Proof of delivery') },
  { view: 'Infrastructure dependency', key: 'infra-layers', label: 'A · Layers down to the power supply', build: infra.layers },
  { view: 'Infrastructure dependency', key: 'infra-impact', label: 'B · What stops if one item fails', build: () => infra.impact('ham-ups-01') },
  { view: 'Network plan', key: 'plan-matrix', label: 'A · Zone matrix', build: () => ({ nodes: [], edges: [], groups: [], legend: [], chips: [['Site HAM', true], ['Cloud', true]] }), custom: Matrix },
  { view: 'Network plan', key: 'plan-zones', label: 'B · Zones by trust, segments inside', build: plan.containers },
];
