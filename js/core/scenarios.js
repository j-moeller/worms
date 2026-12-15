/* Scenarios (§7.11): company networks. Coordinates are map units in a 360-wide map.
 * Segments: rounded regions; their nodes are laid out automatically in a grid.
 * Via nodes (routers, gateways) sit between segments and belong to every segment
 * of the links they enforce (§7.4.3). */
(function (root) {
  'use strict';
  const WG = root.WG;

  const seg = (id, name, zone, x, y, w, h, internal = '*') => ({ id, name, zone, x, y, w, h, internal });
  const n = (id, type, segment, o = {}) => Object.assign({ id, type, seg: segment }, o);
  const many = (prefix, count, type, segment, o = {}) =>
    Array.from({ length: count }, (_, i) => n(`${prefix}-${String(i + 1).padStart(2, '0')}`, type, segment, o));
  const via = (id, type, x, y, o = {}) => Object.assign({ id, type, seg: null, x, y }, o);
  // aToB: channels nodes in A may open towards B; bToA: vice versa. [] = blocked, '*' = all
  const link = (a, b, aToB, bToA, viaId, o = {}) => Object.assign({ a, b, aToB, bToA, via: viaId, monitored: false, essential: true }, o);

  WG.SCENARIOS = {
    /* ---------- worm tutorial networks: small, one concept each ---------- */
    'w-office': {
      name: 'Small office',
      segments: [seg('office', 'Office LAN', 'office', 10, 10, 340, 112)],
      nodes: [...many('pc', 6, 'deptPC', 'office'), n('web-01', 'webServer', 'office', { label: 'Intranet', mon: 2 }), n('prn-01', 'printer', 'office'), n('prn-02', 'printer', 'office'), n('tv-01', 'smartTV', 'office')],
      links: [],
    },
    'w-design': {
      name: 'Design studio',
      segments: [seg('office', 'Studio LAN', 'office', 10, 10, 340, 112)],
      nodes: [...many('pc', 6, 'deptPC', 'office'), n('ws-01', 'devWorkstation', 'office', { label: 'CAD workstation' }), n('ws-02', 'devWorkstation', 'office', { label: 'CAD workstation' }), n('prn-01', 'printer', 'office')],
      links: [],
    },
    'w-pivot': {
      name: 'Three floors',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 150, 112),
        seg('dev', 'Dev LAN', 'dev', 200, 10, 150, 112),
        seg('server', 'Server LAN', 'server', 10, 172, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 66), via('rt-02', 'router', 275, 147),
        ...many('pc', 5, 'deptPC', 'office'),
        ...many('lap', 2, 'devLaptop', 'dev'),
        n('cmp-01', 'computeServer', 'server'), n('cmp-02', 'computeServer', 'server'), n('data-01', 'dataServer', 'server'),
      ],
      links: [
        link('office', 'dev', ['files'], ['files'], 'rt-01'),
        link('dev', 'server', ['files'], [], 'rt-02'),
      ],
    },
    'w-direction': {
      name: 'One-way street',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 150, 112),
        seg('dev', 'Dev LAN', 'dev', 200, 10, 150, 112),
      ],
      nodes: [via('rt-01', 'router', 180, 66), ...many('pc', 6, 'deptPC', 'office'), ...many('lap', 2, 'devLaptop', 'dev'), ...many('ws', 3, 'devWorkstation', 'dev')],
      links: [link('dev', 'office', ['files', 'print'], [], 'rt-01')],
    },
    'w-channels': {
      name: 'Locked server room',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 340, 68),
        seg('server', 'Server LAN', 'server', 10, 128, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 103),
        ...many('pc', 5, 'deptPC', 'office'),
        n('ad-01', 'adServer', 'server'), n('data-01', 'dataServer', 'server'), n('cmp-01', 'computeServer', 'server'), n('cmp-02', 'computeServer', 'server'), n('mgmt-01', 'mgmtServer', 'server'),
      ],
      links: [link('office', 'server', ['directory'], ['mgmt'], 'rt-01')],
    },
    'w-soc': {
      name: 'Watched closely',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 150, 156),
        seg('dev', 'Dev LAN', 'dev', 200, 10, 150, 156),
      ],
      nodes: [
        via('rt-01', 'router', 180, 88, { mon: 3 }),
        ...many('pc', 6, 'deptPC', 'office', { mon: 3 }), n('prn-01', 'printer', 'office'), n('prn-02', 'printer', 'office'),
        ...many('ws', 3, 'devWorkstation', 'dev', { mon: 3 }), n('tv-01', 'smartTV', 'dev'),
      ],
      links: [link('office', 'dev', ['files'], ['files', 'print'], 'rt-01', { monitored: true })],
    },
    'w-patch': {
      name: 'Patch Tuesday',
      segments: [seg('office', 'Engineering LAN', 'office', 10, 10, 340, 112)],
      nodes: [...many('pc', 6, 'deptPC', 'office'), ...many('ws', 3, 'devWorkstation', 'office', { label: 'Engineering workstation' })],
      links: [],
    },
    'w-iot': {
      name: 'Forgotten devices',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 150, 156),
        seg('meeting', 'Meeting rooms', 'office', 200, 10, 150, 156),
        seg('dev', 'Dev LAN', 'dev', 10, 216, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 191),
        ...many('pc', 6, 'deptPC', 'office'), n('prn-01', 'printer', 'office'), n('prn-02', 'printer', 'office'),
        ...many('tv', 3, 'smartTV', 'meeting'),
        ...many('ws', 3, 'devWorkstation', 'dev'),
      ],
      links: [
        link('office', 'meeting', ['web'], ['print'], 'rt-01', { essential: false }),
        link('dev', 'office', ['print'], [], 'rt-01', { essential: false }),
        link('meeting', 'dev', ['files'], ['web'], 'rt-01', { essential: false }),
      ],
    },
    'w-keys': {
      name: 'Head office',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 106, 156),
        seg('branch', 'Branch office', 'office', 127, 10, 106, 156),
        seg('dev', 'Dev LAN', 'dev', 244, 10, 106, 156),
        seg('server', 'Server LAN', 'server', 10, 222, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 196),
        ...many('pc', 5, 'deptPC', 'office'),
        n('pc-06', 'deptPC', 'branch'), n('pc-07', 'deptPC', 'branch'), n('pc-08', 'deptPC', 'branch'), n('pc-09', 'deptPC', 'branch'),
        ...many('lap', 2, 'devLaptop', 'dev'), ...many('ws', 2, 'devWorkstation', 'dev'),
        n('ad-01', 'adServer', 'server'), n('mgmt-01', 'mgmtServer', 'server'), n('git-01', 'gitServer', 'server'),
      ],
      links: [
        link('office', 'server', ['directory', 'web'], ['mgmt'], 'rt-01'),
        link('branch', 'server', ['directory'], ['mgmt'], 'rt-01'),
        link('dev', 'server', ['directory', 'web'], ['mgmt'], 'rt-01'),
      ],
    },
    'w-gpu': {
      name: 'ML lab',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 150, 112),
        seg('dev', 'Dev LAN', 'dev', 200, 10, 150, 112),
        seg('server', 'Server LAN', 'server', 10, 172, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 147),
        ...many('pc', 4, 'deptPC', 'office'),
        ...many('lap', 2, 'devLaptop', 'dev'), ...many('ws', 2, 'devWorkstation', 'dev'),
        n('gpu-01', 'gpuServer', 'server'), n('cmp-01', 'computeServer', 'server'), n('data-01', 'dataServer', 'server'),
      ],
      links: [
        link('office', 'server', ['files'], ['mgmt'], 'rt-01'),
        link('dev', 'server', ['files', 'ai'], ['mgmt'], 'rt-01'),
      ],
    },

    /* ---------- AI-worm campaign networks ---------- */
    'a-startup': {
      name: 'Start-up',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 150, 112),
        seg('dev', 'Dev LAN', 'dev', 200, 10, 150, 112),
        seg('server', 'Server LAN', 'server', 10, 172, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 147),
        ...many('pc', 3, 'deptPC', 'office'), n('prn-01', 'printer', 'office'),
        ...many('lap', 3, 'devLaptop', 'dev'), n('ws-01', 'devWorkstation', 'dev'),
        n('cmp-01', 'computeServer', 'server'), n('data-01', 'dataServer', 'server'),
      ],
      links: [
        link('dev', 'office', ['print', 'files'], ['web'], 'rt-01', { essential: false }),
        link('office', 'server', ['files', 'directory'], ['mgmt'], 'rt-01'),
        link('dev', 'server', ['files', 'remote', 'db'], ['mgmt'], 'rt-01'),
      ],
    },
    'a-devteam': {
      name: 'Dev team',
      segments: [
        seg('office', 'Office LAN', 'office', 10, 10, 150, 112),
        seg('dev', 'Dev LAN', 'dev', 200, 10, 150, 112),
        seg('server', 'Server LAN', 'server', 10, 172, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 147),
        ...many('pc', 4, 'deptPC', 'office'), n('prn-01', 'printer', 'office'),
        ...many('lap', 3, 'devLaptop', 'dev'), ...many('ws', 2, 'devWorkstation', 'dev'), n('git-01', 'gitServer', 'dev'),
        n('gpu-01', 'gpuServer', 'server'), n('data-01', 'dataServer', 'server'), n('cmp-01', 'computeServer', 'server'),
      ],
      links: [
        link('dev', 'office', ['print'], ['web'], 'rt-01', { essential: false }),
        link('office', 'server', ['files', 'directory'], ['mgmt'], 'rt-01'),
        link('dev', 'server', ['ai', 'files', 'directory'], ['mgmt'], 'rt-01'),
      ],
    },
    'a-edge': {
      name: 'Retail chain',
      segments: [
        seg('store', 'Shop floor', 'office', 10, 10, 150, 156),
        seg('office', 'Back office', 'office', 200, 10, 150, 156),
        seg('dc', 'Data centre', 'server', 10, 216, 340, 68),
      ],
      nodes: [
        via('rt-01', 'router', 180, 88), via('rt-02', 'router', 275, 191, { label: 'Data-centre router' }),
        n('pc-01', 'deptPC', 'store', { label: 'Till' }), n('pc-02', 'deptPC', 'store', { label: 'Till' }), n('pc-03', 'deptPC', 'store', { label: 'Till' }),
        ...many('tv', 5, 'smartTV', 'store', { label: 'Digital signage' }), n('prn-01', 'printer', 'store'),
        ...many('lap', 4, 'devLaptop', 'office', { label: 'Manager laptop' }), n('pc-04', 'deptPC', 'office'), n('pc-05', 'deptPC', 'office'), n('prn-02', 'printer', 'office'),
        n('gpu-01', 'gpuServer', 'dc', { label: 'Demand-forecast GPU' }), n('data-01', 'dataServer', 'dc'), n('cmp-01', 'computeServer', 'dc'),
      ],
      links: [
        link('store', 'office', ['print'], ['web', 'files'], 'rt-01', { essential: false }),
        link('office', 'dc', ['db'], ['mgmt'], 'rt-02'),
      ],
    },
  };

  /* Example Corp (§9): the reference network. Variants for AI-worm levels 2 and 4. */
  function corp() {
    return {
      name: 'Example Corp',
      segments: [
        seg('internet', 'Internet', 'internet', 10, 8, 340, 30, []),
        seg('dmz', 'DMZ', 'dmz', 10, 70, 150, 70),
        seg('remote', 'Remote access', 'remote', 200, 70, 150, 70),
        seg('office', 'Office LAN', 'office', 10, 175, 150, 156),
        seg('dev', 'Dev LAN', 'dev', 200, 175, 150, 112),
        seg('server', 'Server LAN', 'server', 10, 372, 340, 68),
      ],
      nodes: [
        via('gw-01', 'gateway', 180, 105), via('rt-01', 'router', 180, 352),
        n('web-01', 'webServer', 'dmz'), n('mail-01', 'mailServer', 'dmz'),
        n('vpn-01', 'vpnServer', 'remote'),
        ...many('pc', 6, 'deptPC', 'office'), n('prn-01', 'printer', 'office'), n('prn-02', 'printer', 'office'), n('tv-01', 'smartTV', 'office', { label: 'Meeting-room TV' }),
        ...many('lap', 3, 'devLaptop', 'dev'), ...many('ws', 2, 'devWorkstation', 'dev'), n('git-01', 'gitServer', 'dev'),
        n('ad-01', 'adServer', 'server'), n('data-01', 'dataServer', 'server'), n('mgmt-01', 'mgmtServer', 'server'), n('cmp-01', 'computeServer', 'server'), n('gpu-01', 'gpuServer', 'server'),
      ],
      links: [
        link('internet', 'dmz', ['web', 'mail'], ['mail', 'web', 'ai'], 'gw-01', { monitored: true }),
        link('internet', 'remote', ['vpn'], [], 'gw-01', { monitored: true }),
        link('internet', 'office', [], ['web', 'ai'], 'gw-01', { monitored: true }),
        link('internet', 'dev', [], ['web', 'ai'], 'gw-01', { monitored: true }),
        link('dmz', 'office', [], ['web', 'mail'], 'gw-01', { monitored: true }),
        link('dmz', 'dev', [], ['web', 'mail'], 'gw-01', { monitored: true }),
        link('dmz', 'server', ['db', 'directory'], ['mgmt'], 'rt-01'),
        link('remote', 'dev', ['remote', 'web', 'files'], [], 'rt-01', { essential: false }),
        link('office', 'server', ['files', 'directory'], ['mgmt'], 'rt-01'),
        link('dev', 'server', ['files', 'directory', 'remote', 'db', 'ai'], ['mgmt'], 'rt-01'),
        link('dev', 'office', ['print'], [], 'rt-01', { essential: false }),
      ],
    };
  }
  WG.SCENARIOS.corp = corp();
  // Inbox: AI assistants everywhere, also on office PCs
  WG.SCENARIOS['corp-inbox'] = Object.assign(corp(), { name: 'Example Corp (AI everywhere)' });
  for (const d of WG.SCENARIOS['corp-inbox'].nodes) if (d.type === 'deptPC') d.stack = { add: ['aiAssistant'] };
  // SOC: everything is watched more closely
  WG.SCENARIOS['corp-soc'] = Object.assign(corp(), { name: 'Example Corp (24/7 SOC)' });
  for (const d of WG.SCENARIOS['corp-soc'].nodes) {
    const t = WG.NODE_TYPES[d.type];
    if (t.mon > 0) d.mon = Math.min(3, t.mon + 1);
  }
  for (const l of WG.SCENARIOS['corp-soc'].links) l.monitored = true;
})(typeof window !== 'undefined' ? window : globalThis);
