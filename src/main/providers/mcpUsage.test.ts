import { describe, expect, it } from 'vitest';
import { parseMcpList } from './mcpUsage';

describe('parseMcpList', () => {
  it('reads name, target and status of each server', () => {
    const out = `Checking MCP server health…

claude.ai ElevenLabs: https://api.elevenlabs.io/v1/mcp - ✔ Connected
claude.ai Higgsfield: https://mcp.higgsfield.ai/mcp - ! Needs authentication
heygen: https://mcp.heygen.com/mcp/v1/ (HTTP) - ✔ Connected
broken: node x.js - ✘ Failed to connect`;
    expect(parseMcpList(out)).toEqual([
      { name: 'claude.ai ElevenLabs', target: 'https://api.elevenlabs.io/v1/mcp', status: 'connected' },
      { name: 'claude.ai Higgsfield', target: 'https://mcp.higgsfield.ai/mcp', status: 'auth' },
      { name: 'heygen', target: 'https://mcp.heygen.com/mcp/v1/', status: 'connected' },
      { name: 'broken', target: 'node x.js', status: 'failed' },
    ]);
  });
});
