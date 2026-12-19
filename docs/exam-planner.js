'use strict';

/**
 * Planificación del examen sin dependencias de interfaz.
 * El editor decide cómo presentar las preguntas; aquí solo se seleccionan.
 */
const FolioExams = (() => {
  function shuffle(items, random = Math.random) {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [copy[index], copy[other]] = [copy[other], copy[index]];
    }
    return copy;
  }

  // The slot belongs to the option at the time the teacher pins it.
  function shuffleOptions(options, reorder = shuffle, pinned = option => option.pinned === true) {
    const free = options.filter(option => !pinned(option));
    if (free.length < 2) return options.slice();
    const mixed = reorder(free);
    let next = 0;
    return options.map(option => pinned(option) ? option : mixed[next++]);
  }

  function slot(q) {
    const group = typeof q.exclusionGroup === 'string'
      ? q.exclusionGroup.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es') : '';
    return group ? 'group:' + group : 'id:' + q.id;
  }

  function capacity(items) {
    return new Set(items.map(slot)).size;
  }

  function plan(questions, count, distribution = 'random', weights = {}) {
    const n = Number(count);
    const pool = Array.isArray(questions) ? questions : [];

    if (!Number.isInteger(n) || n < 1 || n > 500) {
      return { error: 'Indica entre 1 y 500 preguntas.', pool };
    }
    if (n > pool.length) {
      return { error: `Hay ${pool.length} preguntas disponibles; necesitas ${n}.`, pool };
    }
    const grouped = pool.some(q => q.exclusionGroup);
    if (distribution === 'random') {
      if (!grouped) return { pool, n, alloc: null };
      return { ...exact(pool, [{ label: '', n, items: pool }]), alloc: null };
    }

    const topics = [...new Set(pool.map(question => question.topic))]
      .sort((a, b) => a.localeCompare(b, 'es'));
    const total = topics.reduce((sum, topic) => sum + (weights[topic] || 0), 0);

    const valid = topics.every(topic => Number.isInteger(weights[topic])
      && weights[topic] >= 0 && weights[topic] <= 100);
    if (total !== 100 || !valid) {
      return { error: `Los porcentajes deben sumar 100 %. Suma actual: ${total} %.`, pool };
    }

    const alloc = topics.map(topic => {
      const exact = n * weights[topic] / 100;
      return {
        topic,
        n: Math.floor(exact),
        remainder: exact % 1,
        available: pool.filter(question => question.topic === topic).length
      };
    });

    // Reparto por restos mayores: los porcentajes producen exactamente n preguntas.
    let remaining = n - alloc.reduce((sum, item) => sum + item.n, 0);
    for (const item of [...alloc].sort((a, b) => b.remainder - a.remainder)) {
      if (remaining <= 0) break;
      item.n++;
      remaining--;
    }

    const lacking = alloc.find(item => item.n > item.available);
    if (lacking) {
      return {
        error: `${lacking.topic}: necesitas ${lacking.n} preguntas y hay ${lacking.available}.`,
        pool, alloc
      };
    }
    if (grouped) {
      const result = exact(pool, alloc.map(a => ({
        label: a.topic, n: a.n, items: pool.filter(q => q.topic === a.topic)
      })));
      return { ...result, alloc };
    }
    return { pool, n, alloc };
  }

  // Each question can fill one slot only. Reassign an earlier match when
  // a later group needs a question shared by several tags.
  function exact(pool, groups, random = Math.random) {
    const n = groups.reduce((sum, group) => sum + group.n, 0);
    if (!groups.every(g => Number.isInteger(g.n) && g.n >= 0) || n < 1 || n > 500)
      return { pool, error: 'Indica entre 1 y 500 preguntas.' };
    const alloc = groups.filter(g => g.n).map(g => ({
      topic: g.label, n: g.n, available: capacity(g.items)
    }));
    const wanted = groups.filter(g => g.n).map(g => ({ ...g, items: shuffle(g.items, random) }));
    const owner = new Map();
    function assign(group, visited) {
      if (visited.has(group)) return false;
      visited.add(group);
      for (const q of group.items) {
        const key = slot(q);
        const previous = owner.get(key);
        if (!previous || assign(previous.group, visited)) {
          owner.set(key, { q, group });
          return true;
        }
      }
      return false;
    }
    for (const group of wanted) {
      for (let i = 0; i < group.n; i++) {
        if (!assign(group, new Set()))
          return { pool, alloc, error: pool.some(q => q.exclusionGroup)
            ? 'Reparto imposible. Solo se admite una pregunta por grupo de exclusión. Ajusta las cantidades o los filtros.'
            : 'No hay suficientes preguntas distintas para este reparto.' };
      }
    }
    return { pool, alloc, n, selected: [...owner.values()].map(item => item.q) };
  }

  return { shuffle, shuffleOptions, plan, exact, capacity };
})();

if (typeof module !== 'undefined') module.exports = FolioExams;
