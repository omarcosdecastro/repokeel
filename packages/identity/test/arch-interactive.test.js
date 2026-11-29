/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import { renderInteractiveArchitectureHtml } from '../src/arch-interactive.js';

test('packages/identity: renderInteractiveArchitectureHtml generates standalone, valid HTML', () => {
  const model = {
    title: 'Microservices Mesh',
    description: 'Autonomous microservices mesh architecture',
    components: [
      {
        id: 'web-front',
        label: 'Web Frontend',
        sublabel: 'Next.js App Router',
        tag: 'v2.1',
        type: 'cloud',
        pos: [50, 100],
        size: [160, 64],
        sources: [{ path: 'apps/web/page.tsx', lines: [1, 50] }]
      },
      {
        id: 'api-service',
        label: 'API Core',
        sublabel: 'Node.js Microservice',
        type: 'backend',
        pos: [300, 100],
        size: [160, 64],
        sources: [{ path: 'packages/core/src/index.js', lines: [1, 30] }]
      }
    ],
    connections: [
      { id: 'c1', from: 'web-front', to: 'api-service', label: 'HTTP / GraphQL' }
    ],
    boundaries: [
      { id: 'cloud-vpc', label: 'VPC Edge', pos: [30, 60], size: [460, 140], wraps: ['web-front', 'api-service'] }
    ]
  };

  const html = renderInteractiveArchitectureHtml(model, { theme: 'dark' });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('<title>Microservices Mesh — Architecture Explorer</title>'));
  assert.ok(html.includes('data-theme="dark"'));
  assert.ok(html.includes('Web Frontend'));
  assert.ok(html.includes('Next.js App Router'));
  assert.ok(html.includes('v2.1'));
  assert.ok(html.includes('apps/web/page.tsx'));
  assert.ok(html.includes('id="arch-canvas"'));
  assert.ok(html.includes('id="btn-theme"'));
  assert.ok(html.includes('id="btn-reset"'));
  assert.ok(html.includes('Composition Quality'));
});

test('packages/identity: renderInteractiveArchitectureHtml escapes malicious input safely', () => {
  const maliciousModel = {
    title: '<script>alert("xss")</script>',
    components: [
      {
        id: 'c1',
        label: 'Evil <img src=x onerror=alert(1)>',
        pos: [10, 10],
        size: [100, 50]
      }
    ]
  };

  const html = renderInteractiveArchitectureHtml(maliciousModel);
  assert.ok(!html.includes('<script>alert("xss")</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
});
