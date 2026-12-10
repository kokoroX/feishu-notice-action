'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPayload } = require('../scripts/build-payload');

const FIXED_TIME = '2026-12-10 21:56:42';

test('push event with HEAD_COMMIT_MESSAGE renders hr + plain_text div + hr + primary button', () => {
  const payload = buildPayload(
    {
      NOTICE_TITLE: '【开发环境】即刻租赁 API 服务发布成功通知',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**服务**：即刻租赁 API\n**环境**：dev',
      HEAD_COMMIT_MESSAGE: 'feat(api): add order filter <tag> & *stars*',
      BUTTON_TEXT: '访问页面',
      BUTTON_LINK: 'https://dev.wanxiangos.com/',
    },
    FIXED_TIME,
  );

  assert.equal(payload.msg_type, 'interactive');
  assert.equal(payload.card.header.template, 'green');
  assert.deepEqual(
    payload.card.elements.map((el) => el.tag),
    ['note', 'markdown', 'hr', 'div', 'hr', 'action'],
  );
  assert.equal(payload.card.elements[3].text.tag, 'plain_text');
  assert.equal(payload.card.elements[3].text.content, 'feat(api): add order filter <tag> & *stars*');
  assert.equal(payload.card.elements[5].actions.length, 1);
  assert.equal(payload.card.elements[5].actions[0].type, 'primary');
});

test('release event with RELEASE_BODY converts ATX headings and renders markdown block', () => {
  const payload = buildPayload(
    {
      NOTICE_TITLE: '【生产环境】万相云管 React 服务发布成功通知',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**服务**：【生产环境】万相云管 React\n**环境**：prod',
      RELEASE_BODY: '## 变更内容（相对 v1.0.3）\r\n\r\n- **#404**：允许代发订单手动录入单号\r\n\r\n### 预发验证基线\r\n- Staging Tag: `v1.0.4-rc.1`',
      RELEASE_URL: 'https://github.com/0xTeams/JikeRentalAdmin/releases/tag/v1.0.4',
      BUTTON_TEXT: '访问页面',
      BUTTON_LINK: 'https://win.wanxiangos.com/',
    },
    FIXED_TIME,
  );

  assert.deepEqual(
    payload.card.elements.map((el) => el.tag),
    ['note', 'markdown', 'hr', 'markdown', 'hr', 'action'],
  );
  const releaseContent = payload.card.elements[3].content;
  assert.match(releaseContent, /\*\*变更内容（相对 v1\.0\.3）\*\*/);
  assert.match(releaseContent, /\*\*预发验证基线\*\*/);
  assert.doesNotMatch(releaseContent, /^#{1,6}\s/m);
});

test('release event with empty or comment-only RELEASE_BODY omits message block and keeps single hr', () => {
  for (const body of ['', '   \n\n  ', '<!-- auto-generated empty comment -->\n  ']) {
    const payload = buildPayload(
      {
        NOTICE_TITLE: 'Release Notice',
        NOTICE_COLOR: 'green',
        NOTICE_MARKDOWN: '**环境**：prod',
        RELEASE_BODY: body,
        BUTTON_TEXT: '访问页面',
        BUTTON_LINK: 'https://win.wanxiangos.com/',
      },
      FIXED_TIME,
    );

    assert.deepEqual(
      payload.card.elements.map((el) => el.tag),
      ['note', 'markdown', 'hr', 'action'],
    );
  }
});

test('workflow_dispatch without commit or release body omits message block', () => {
  const payload = buildPayload(
    {
      NOTICE_TITLE: 'Manual Deploy',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**触发**：workflow_dispatch',
      BUTTON_TEXT: '查看 Actions',
      BUTTON_LINK: 'https://github.com/0xTeams/JikeRental/actions/runs/123',
    },
    FIXED_TIME,
  );

  assert.deepEqual(
    payload.card.elements.map((el) => el.tag),
    ['note', 'markdown', 'hr', 'action'],
  );
});

test('explicit NOTICE_MESSAGE overrides HEAD_COMMIT_MESSAGE and RELEASE_BODY', () => {
  const payload = buildPayload(
    {
      NOTICE_TITLE: 'Miniapp Trial',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**服务**：小程序',
      NOTICE_MESSAGE: '## 说明\n修复扫码体验版说明展示',
      HEAD_COMMIT_MESSAGE: 'chore: bump version',
      RELEASE_BODY: 'release notes',
      BUTTON_TEXT: '查看体验码',
      BUTTON_LINK: 'https://example.com/qr',
    },
    FIXED_TIME,
  );

  assert.equal(payload.card.elements[3].tag, 'markdown');
  assert.equal(payload.card.elements[3].content, '**说明**\n修复扫码体验版说明展示');
});

test('AUTO_MESSAGE=false suppresses commit and release body while keeping explicit NOTICE_MESSAGE', () => {
  const suppressed = buildPayload(
    {
      NOTICE_TITLE: 'Suppressed',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**服务**：小程序',
      AUTO_MESSAGE: 'false',
      HEAD_COMMIT_MESSAGE: 'commit msg',
      RELEASE_BODY: 'release body',
      BUTTON_TEXT: '查看',
      BUTTON_LINK: 'https://example.com',
    },
    FIXED_TIME,
  );
  assert.deepEqual(
    suppressed.card.elements.map((el) => el.tag),
    ['note', 'markdown', 'hr', 'action'],
  );

  const withCustom = buildPayload(
    {
      NOTICE_TITLE: 'Custom With Auto False',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**服务**：小程序',
      AUTO_MESSAGE: 'false',
      NOTICE_MESSAGE: '自定义版本说明',
      HEAD_COMMIT_MESSAGE: 'commit msg',
      BUTTON_TEXT: '查看',
      BUTTON_LINK: 'https://example.com',
    },
    FIXED_TIME,
  );
  assert.deepEqual(
    withCustom.card.elements.map((el) => el.tag),
    ['note', 'markdown', 'hr', 'markdown', 'hr', 'action'],
  );
  assert.equal(withCustom.card.elements[3].content, '自定义版本说明');
});

test('truncates long RELEASE_BODY with release link and long commit message without link', () => {
  const longRelease = Array.from({ length: 20 }, (_, i) => `- item ${i}: ${'x'.repeat(20)}`).join('\n');
  const releasePayload = buildPayload(
    {
      NOTICE_TITLE: 'Long Release',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**环境**：prod',
      RELEASE_BODY: longRelease,
      RELEASE_URL: 'https://github.com/0xTeams/JikeRentalAdmin/releases/tag/v1.0.5',
      MESSAGE_MAX_LENGTH: '150',
    },
    FIXED_TIME,
  );

  const releaseText = releasePayload.card.elements[3].content;
  assert.match(releaseText, /……（内容已截断，\[查看完整 Release\]\(https:\/\/github\.com\/0xTeams\/JikeRentalAdmin\/releases\/tag\/v1\.0\.5\)\）$/);

  const longCommit = 'a'.repeat(180);
  const commitPayload = buildPayload(
    {
      NOTICE_TITLE: 'Long Commit',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: '**环境**：dev',
      HEAD_COMMIT_MESSAGE: longCommit,
      MESSAGE_MAX_LENGTH: '100',
    },
    FIXED_TIME,
  );
  const commitText = commitPayload.card.elements[3].text.content;
  assert.match(commitText, /……（内容已截断）$/);
});

test('quotes, backslashes, and newlines produce valid JSON', () => {
  const payload = buildPayload(
    {
      NOTICE_TITLE: 'Title "with" \\quotes\\',
      NOTICE_COLOR: 'red',
      NOTICE_MARKDOWN: 'Line 1 "quoted"\nLine 2 \\path\\',
      BUTTON_TEXT: 'Go "Now"',
      BUTTON_LINK: 'https://example.com/?a=1&b=2',
      HEAD_COMMIT_MESSAGE: 'fix: handle "quotes" and \\backslash\non two lines',
    },
    FIXED_TIME,
  );

  const serialized = JSON.stringify(payload);
  const reparsed = JSON.parse(serialized);
  assert.equal(reparsed.card.header.title.content, 'Title "with" \\quotes\\');
  assert.equal(reparsed.card.elements[3].text.content, 'fix: handle "quotes" and \\backslash\non two lines');
});

test('handles dual buttons, primary-only, and zero buttons without trailing hr', () => {
  const dual = buildPayload(
    {
      NOTICE_TITLE: 'Dual',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: 'ok',
      BUTTON_TEXT: '访问页面',
      BUTTON_LINK: 'https://win.wanxiangos.com/',
      SECONDARY_BUTTON_TEXT: '查看 Actions',
      SECONDARY_BUTTON_LINK: 'https://github.com/0xTeams/JikeRental/actions/runs/1',
    },
    FIXED_TIME,
  );
  assert.equal(dual.card.elements[3].actions.length, 2);
  assert.equal(dual.card.elements[3].actions[0].type, 'primary');
  assert.equal(dual.card.elements[3].actions[1].type, 'default');

  const noButtons = buildPayload(
    {
      NOTICE_TITLE: 'No Buttons',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: 'ok',
    },
    FIXED_TIME,
  );
  assert.deepEqual(
    noButtons.card.elements.map((el) => el.tag),
    ['note', 'markdown'],
  );
});

test('NOTE_TEXT is appended to timestamp when present and omitted when empty', () => {
  const withNote = buildPayload(
    {
      NOTICE_TITLE: 'With Note',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: 'ok',
      NOTE_TEXT: '0xTeams/JikeRentalAdmin',
    },
    FIXED_TIME,
  );
  assert.equal(withNote.card.elements[0].elements[0].content, `${FIXED_TIME} · 0xTeams/JikeRentalAdmin`);

  const withoutNote = buildPayload(
    {
      NOTICE_TITLE: 'Without Note',
      NOTICE_COLOR: 'green',
      NOTICE_MARKDOWN: 'ok',
    },
    FIXED_TIME,
  );
  assert.equal(withoutNote.card.elements[0].elements[0].content, FIXED_TIME);
});
