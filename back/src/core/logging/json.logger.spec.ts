import { JsonLogger } from './json.logger';

describe('JSON stdout logger', () => {
  it('keeps multiline errors in one parseable line and attaches required fields', () => {
    const write = jest.spyOn(process.stdout, 'write').mockReturnValue(true);
    try {
      const logger = new JsonLogger();
      logger.error(new Error('line 1\nline 2'));
      logger.log({ message: 'completed', status: 200, requestId: 'abc' });
      const lines = write.mock.calls.map(([line]) => String(line));
      for (const line of lines) {
        expect(line.split('\n')).toHaveLength(2);
        expect(JSON.parse(line)).toMatchObject({
          'service.name': 'bazhov-api', timestamp: expect.any(String), message: expect.any(String),
        });
      }
      expect(JSON.parse(lines[0])).toMatchObject({ level: 'error', message: 'line 1\nline 2' });
      expect(JSON.parse(lines[1])).toMatchObject({ level: 'info', status: 200, requestId: 'abc' });
    } finally { write.mockRestore(); }
  });
});
