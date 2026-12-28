// Handcrafted 2D balance puzzle levels
// Slots are defined in normalized units relative to the fulcrum (0 = fulcrum).
// Torque = sum(mass * slotPosition). Equilibrium when net torque == 0.

export const LEVELS = [
  {
    id: 1,
    title: 'First Light',
    hint: 'Place the 2kg brass weight on the opposite side at equal distance to balance.',
    fulcrumOffset: 0,
    slots: [-3, -2, -1, 1, 2, 3],
    fixedWeights: [
      { slot: -2, mass: 2, label: '2kg' }
    ],
    availableWeights: [
      { id: 'w1', mass: 2, label: '2kg' }
    ],
    toleranceDeg: 1.5
  },
  {
    id: 2,
    title: 'Leverage',
    hint: 'A lighter weight further from the fulcrum can balance a heavier weight closer in.',
    fulcrumOffset: 0,
    slots: [-4, -3, -2, -1, 1, 2, 3, 4],
    fixedWeights: [
      { slot: -1, mass: 4, label: '4kg' }
    ],
    availableWeights: [
      { id: 'w1', mass: 2, label: '2kg' },
      { id: 'w2', mass: 1, label: '1kg' }
    ],
    toleranceDeg: 1.5
  },
  {
    id: 3,
    title: 'Lunar Phases',
    hint: 'Combine multiple weights on different slots to cancel out the lunar relic.',
    fulcrumOffset: 0,
    slots: [-4, -3, -2, -1, 1, 2, 3, 4],
    fixedWeights: [
      { slot: -3, mass: 3, label: '3kg' },
      { slot: 1, mass: 2, label: '2kg' }
    ],
    availableWeights: [
      { id: 'w1', mass: 3, label: '3kg' },
      { id: 'w2', mass: 1, label: '1kg' }
    ],
    toleranceDeg: 1.4
  },
  {
    id: 4,
    title: 'Shifted Fulcrum',
    hint: 'The pivot is off-center! Pay attention to the distance numbers on the beam.',
    fulcrumOffset: -1, // visual shift, slots are still relative to fulcrum
    slots: [-2, -1, 1, 2, 3, 4, 5],
    fixedWeights: [
      { slot: -2, mass: 5, label: '5kg' }
    ],
    availableWeights: [
      { id: 'w1', mass: 2, label: '2kg' },
      { id: 'w2', mass: 2, label: '2kg' },
      { id: 'w3', mass: 1, label: '1kg' }
    ],
    toleranceDeg: 1.3
  },
  {
    id: 5,
    title: 'Eclipse Alignment',
    hint: 'Balance both sides precisely so the observatory dome locks onto totality.',
    fulcrumOffset: 0,
    slots: [-4, -3, -2, -1, 1, 2, 3, 4],
    fixedWeights: [
      { slot: -4, mass: 2, label: '2kg' },
      { slot: -1, mass: 3, label: '3kg' }
    ],
    availableWeights: [
      { id: 'w1', mass: 3, label: '3kg' },
      { id: 'w2', mass: 2, label: '2kg' },
      { id: 'w3', mass: 1, label: '1kg' }
    ],
    toleranceDeg: 1.2
  },
  {
    id: 6,
    title: 'Grand Orrery',
    hint: 'Master puzzle: use all celestial weights to achieve zero net torque.',
    fulcrumOffset: 0,
    slots: [-4, -3, -2, -1, 1, 2, 3, 4],
    fixedWeights: [
      { slot: -3, mass: 4, label: '4kg' },
      { slot: 2, mass: 3, label: '3kg' }
    ],
    availableWeights: [
      { id: 'w1', mass: 2, label: '2kg' },
      { id: 'w2', mass: 2, label: '2kg' },
      { id: 'w3', mass: 1, label: '1kg' }
    ],
    toleranceDeg: 1.0
  }
];
