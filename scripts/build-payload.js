'use strict';

function formatShanghaiDateTime(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return formatter.format(date).replace('T', ' ');
}

function cleanText(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeMarkdownHeadings(text) {
  return text
    .replace(/^#{1,6}\s+(.+?)\s*#*$/gm, '**$1**')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseMaxLength(rawValue) {
  const parsed = Number.parseInt(String(rawValue || '').trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 1000;
  }
  return Math.max(50, parsed);
}

function truncateMessage(text, maxLength, source, releaseUrl) {
  const codePoints = Array.from(text);
  if (codePoints.length <= maxLength) {
    return text;
  }

  let cut = maxLength;
  const windowStart = Math.max(0, maxLength - 120);
  const lastNewline = codePoints.slice(0, maxLength).lastIndexOf('\n');
  if (lastNewline > windowStart) {
    cut = lastNewline;
  }

  const truncated = codePoints.slice(0, cut).join('').trimEnd();
  const trimmedReleaseUrl = (releaseUrl || '').trim();
  if (source === 'release' && trimmedReleaseUrl) {
    return `${truncated}\n\n……（内容已截断，[查看完整 Release](${trimmedReleaseUrl})）`;
  }
  return `${truncated}\n\n……（内容已截断）`;
}

function resolveMessage(env) {
  const customMessage = cleanText(env.NOTICE_MESSAGE);
  let resolved = null;

  if (customMessage) {
    resolved = { text: customMessage, source: 'custom' };
  } else {
    const autoMessage = String(env.AUTO_MESSAGE ?? 'true').trim().toLowerCase() !== 'false';
    if (autoMessage) {
      const headCommit = cleanText(env.HEAD_COMMIT_MESSAGE);
      const workflowRunCommit = cleanText(env.WORKFLOW_RUN_COMMIT_MESSAGE);
      const releaseBody = cleanText(env.RELEASE_BODY);

      if (headCommit) {
        resolved = { text: headCommit, source: 'commit' };
      } else if (workflowRunCommit) {
        resolved = { text: workflowRunCommit, source: 'commit' };
      } else if (releaseBody) {
        resolved = { text: releaseBody, source: 'release' };
      }
    }
  }

  if (!resolved) {
    return null;
  }

  let { text, source } = resolved;
  if (source === 'release' || source === 'custom') {
    text = normalizeMarkdownHeadings(text);
    if (!text) {
      return null;
    }
  }

  const maxLength = parseMaxLength(env.MESSAGE_MAX_LENGTH);
  text = truncateMessage(text, maxLength, source, env.RELEASE_URL);
  return { text, source };
}

function buildButton(text, url, type) {
  const trimmedText = (text || '').trim();
  const trimmedUrl = (url || '').trim();
  if (!trimmedText || !trimmedUrl) {
    return null;
  }
  return {
    tag: 'button',
    text: {
      tag: 'plain_text',
      content: trimmedText,
    },
    type,
    multi_url: {
      url: trimmedUrl,
      pc_url: '',
      android_url: '',
      ios_url: '',
    },
  };
}

function buildPayload(env = process.env, dateTimeOverride) {
  const dateTime = (dateTimeOverride || env.DATE_TIME || formatShanghaiDateTime()).trim();
  const noteText = (env.NOTE_TEXT || '').trim();
  const noteContent = noteText ? `${dateTime} · ${noteText}` : dateTime;

  const mainMarkdown = String(env.NOTICE_MARKDOWN || '')
    .replace(/\r\n?/g, '\n')
    .trim();

  const elements = [
    {
      tag: 'note',
      elements: [
        {
          tag: 'plain_text',
          content: noteContent,
        },
      ],
    },
    {
      tag: 'markdown',
      content: mainMarkdown,
    },
  ];

  const message = resolveMessage(env);
  if (message) {
    elements.push({ tag: 'hr' });
    if (message.source === 'commit') {
      elements.push({
        tag: 'div',
        text: {
          tag: 'plain_text',
          content: message.text,
        },
      });
    } else {
      elements.push({
        tag: 'markdown',
        content: message.text,
      });
    }
  }

  const actions = [
    buildButton(env.BUTTON_TEXT, env.BUTTON_LINK, 'primary'),
    buildButton(env.SECONDARY_BUTTON_TEXT, env.SECONDARY_BUTTON_LINK, 'default'),
  ].filter(Boolean);

  if (actions.length > 0) {
    elements.push({ tag: 'hr' });
    elements.push({
      tag: 'action',
      actions,
    });
  }

  return {
    msg_type: 'interactive',
    card: {
      config: {
        wide_screen_mode: true,
      },
      elements,
      header: {
        template: (env.NOTICE_COLOR || 'blue').trim(),
        title: {
          content: (env.NOTICE_TITLE || '').trim(),
          tag: 'plain_text',
        },
      },
    },
  };
}

module.exports = {
  buildPayload,
  cleanText,
  formatShanghaiDateTime,
  normalizeMarkdownHeadings,
  parseMaxLength,
  resolveMessage,
  truncateMessage,
};

if (require.main === module) {
  process.stdout.write(`${JSON.stringify(buildPayload(process.env))}\n`);
}
