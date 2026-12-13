const { AREAS, rate, completionStats, mondayOf, weekRange } = require('../src/services/statsService');

describe('statsService (M7 – Weekly Statistics)', () => {
  describe('AREAS', () => {
    it('defines the 5 development areas in canonical order', () => {
      expect(AREAS).toEqual(['language', 'motor', 'cognitive', 'social_emotional', 'self_care']);
    });
  });

  describe('rate()', () => {
    it('returns null when there are no tasks (FR-M7-04)', () => {
      expect(rate(0, 0)).toBeNull();
    });

    it('returns 0 when none of the tasks are done', () => {
      expect(rate(0, 5)).toBe(0);
    });

    it('returns 100 when all tasks are done', () => {
      expect(rate(4, 4)).toBe(100);
    });

    it('rounds percentages to the nearest whole number', () => {
      expect(rate(1, 3)).toBe(33);
      expect(rate(2, 3)).toBe(67);
      expect(rate(1, 2)).toBe(50);
    });
  });

  describe('completionStats()', () => {
    it('returns null total rate and empty byArea when no rows exist', () => {
      expect(completionStats([])).toEqual({
        total: { tasks: 0, done: 0, rate: null },
        byArea: [],
      });
    });

    it('filters out areas with 0 tasks and preserves canonical AREAS order (FR-M7-02, FR-M7-03)', () => {
      const rows = [
        { developmentArea: 'self_care', tasks: 2, done: 2 },
        { developmentArea: 'motor', tasks: 0, done: 0 },
        { developmentArea: 'language', tasks: 3, done: 1 },
      ];

      expect(completionStats(rows)).toEqual({
        total: { tasks: 5, done: 3, rate: 60 },
        byArea: [
          { developmentArea: 'language', tasks: 3, done: 1, rate: 33 },
          { developmentArea: 'self_care', tasks: 2, done: 2, rate: 100 },
        ],
      });
    });

    it('ignores rows with unknown development areas', () => {
      const rows = [
        { developmentArea: 'cognitive', tasks: 4, done: 2 },
        { developmentArea: 'unknown_area', tasks: 10, done: 10 },
      ];

      expect(completionStats(rows)).toEqual({
        total: { tasks: 4, done: 2, rate: 50 },
        byArea: [
          { developmentArea: 'cognitive', tasks: 4, done: 2, rate: 50 },
        ],
      });
    });
  });

  describe('mondayOf()', () => {
    it('returns the same YYYY-MM-DD when given a Monday', () => {
      const monday = new Date('2026-12-14T15:30:00Z');
      expect(mondayOf(monday)).toBe('2026-12-14');
    });

    it('returns the Monday of that week for mid-week and Sunday dates', () => {
      const wednesday = new Date('2026-12-16T08:00:00Z');
      const sunday = new Date('2026-12-20T23:59:59Z');
      expect(mondayOf(wednesday)).toBe('2026-12-14');
      expect(mondayOf(sunday)).toBe('2026-12-14');
    });

    it('handles year and month rollbacks accurately', () => {
      const thursdayJan1 = new Date('2026-01-01T10:00:00Z');
      expect(mondayOf(thursdayJan1)).toBe('2025-12-29');
    });
  });

  describe('weekRange()', () => {
    it('returns start and next-Monday end for a valid Monday string', () => {
      expect(weekRange('2026-12-14')).toEqual({
        start: '2026-12-14',
        end: '2026-12-21',
      });
    });

    it('handles month and year boundaries properly', () => {
      expect(weekRange('2026-12-28')).toEqual({
        start: '2026-12-28',
        end: '2027-01-04',
      });
    });

    it('returns an error for malformed or impossible date strings', () => {
      expect(weekRange(null)).toEqual({ error: 'Invalid week' });
      expect(weekRange('14-12-2026')).toEqual({ error: 'Invalid week' });
      expect(weekRange('2026-02-30')).toEqual({ error: 'Invalid week' });
    });

    it('returns an error when the valid date is not a Monday', () => {
      expect(weekRange('2026-12-13')).toEqual({ error: 'Week must start on Monday' }); // Sunday
      expect(weekRange('2026-12-15')).toEqual({ error: 'Week must start on Monday' }); // Tuesday
    });
  });
});