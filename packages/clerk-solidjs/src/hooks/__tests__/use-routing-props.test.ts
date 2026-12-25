import { describe, expect, it } from 'vitest';
import { useRoutingProps } from '../use-routing-props';

describe('useRoutingProps()', () => {
  it('defaults to path routing and requires a path', () => {
    expect(() => useRoutingProps('TestingComponent', {})).toThrowError(
      /The <TestingComponent\/> component uses path-based routing by default/
    );
  });

  it('lets the path prop override the routing options', () => {
    expect(
      useRoutingProps(
        'TestingComponent',
        { path: '/path-prop' },
        { path: '/path-option' }
      )
    ).toEqual({ path: '/path-prop', routing: 'path' });
  });

  it('drops the path option with non-path routing', () => {
    expect(
      useRoutingProps('TestingComponent', { routing: 'hash' } as any, {
        path: '/path-option'
      })
    ).toEqual({ routing: 'hash', path: undefined });
  });

  it('rejects a path prop with non-path routing', () => {
    expect(() =>
      useRoutingProps('TestingComponent', {
        routing: 'virtual',
        path: '/path-prop'
      } as any)
    ).toThrowError(/<TestingComponent\/>/);
  });
});
