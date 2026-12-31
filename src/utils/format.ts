import type { AdminParticipant } from '../types/quiz';

const CLIENT_TOKEN_KEY = 'ce_quiz_client_token_v1';

export function getOrCreateClientToken(): string {
  try {
    const existing = localStorage.getItem(CLIENT_TOKEN_KEY);
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) {
      return existing;
    }
    const token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });
    localStorage.setItem(CLIENT_TOKEN_KEY, token);
    return token;
  } catch {
    return '00000000-0000-4000-8000-000000000001';
  }
}

export function resetDemoClientToken(): void {
  try {
    localStorage.removeItem(CLIENT_TOKEN_KEY);
    localStorage.removeItem('ce_quiz_active_session_v1');
    localStorage.removeItem('ce_quiz_last_result_v1');
  } catch {
    // Ignore storage errors
  }
}

export function formatDurationCompact(durationMs: number | null | undefined): string {
  if (durationMs == null || Number.isNaN(durationMs) || durationMs < 0) {
    return '--:--';
  }
  const totalSeconds = Math.floor(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationVietnamese(durationMs: number | null | undefined): string {
  if (durationMs == null || Number.isNaN(durationMs) || durationMs < 0) {
    return 'Chưa có';
  }
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) {
    return `${seconds} giây`;
  }
  if (seconds === 0) {
    return `${minutes} phút`;
  }
  return `${minutes} phút ${seconds} giây`;
}

export function formatDateTimeVN(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

// Split string into visual grapheme clusters (handles Vietnamese NFC/NFD accents safely as 1 box per letter)
export function splitGraphemes(text: string): string[] {
  const nfc = (text || '').normalize('NFC');
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(nfc), (s) => s.segment);
  }
  return Array.from(nfc);
}

// Compute letter-count pattern per word (e.g. "Hoa hướng dương" -> [3, 5, 5], "pool" -> [4])
export function computeWordLengths(answer: string): number[] {
  const cleaned = (answer || '')
    .normalize('NFC')
    .replace(/[.,!?;:'"()[\]{}\-_~`/\\|@#$%^&*+=<>“”‘’–—]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .map((word) => splitGraphemes(word).length)
    .filter((len) => len > 0);
}

// Strictly clamp user input to match the puzzle's letter boxes + allowed word spaces
export function clampAnswerToWordLengths(
  rawValue: string,
  wordLengths?: number[]
): string {
  if (!wordLengths || wordLengths.length === 0) {
    return rawValue.slice(0, 200);
  }

  const totalLetters = wordLengths.reduce((sum, len) => sum + len, 0);
  const maxSpaces = Math.max(0, wordLengths.length - 1);
  const graphemes = splitGraphemes(rawValue);

  const out: string[] = [];
  let letterCount = 0;
  let spaceCount = 0;

  for (const g of graphemes) {
    if (/^\s+$/.test(g)) {
      if (maxSpaces === 0) continue;
      if (out.length === 0) continue;
      if (out[out.length - 1] === ' ') continue;
      if (spaceCount >= maxSpaces) continue;
      out.push(' ');
      spaceCount += 1;
    } else {
      if (letterCount >= totalLetters) break;
      out.push(g);
      letterCount += 1;
    }
  }

  return out.join('');
}

// Used exclusively in local Demo mode (in Supabase mode, Postgres normalizes & grades server-side)
export function normalizeVietnameseText(input: string, stripDiacritics = true): string {
  let text = (input || '').normalize('NFC').trim().toLowerCase();
  text = text.replace(/[.,!?;:'"()[\]{}\-_~`/\\|@#$%^&*+=<>“”‘’–—]+/g, ' ');
  if (stripDiacritics) {
    text = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }
  return text.replace(/\s+/g, ' ').trim();
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeXml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportParticipantsToCsv(participants: AdminParticipant[]): void {
  const headers = [
    'Hạng',
    'Họ tên / Nickname',
    'Mã thành viên',
    'Trạng thái',
    'Điểm số',
    'Tổng số câu',
    'Thời gian làm bài (giây)',
    'Thời gian (mm:ss)',
    'Bắt đầu lúc',
    'Nộp bài lúc',
  ];

  const rows = participants.map((p) => [
    p.rank ?? '',
    p.player_name,
    p.member_code ?? '',
    p.status === 'submitted' ? 'Đã nộp' : 'Đang làm',
    p.score,
    p.total_questions,
    p.duration_ms != null ? (p.duration_ms / 1000).toFixed(1) : '',
    formatDurationCompact(p.duration_ms),
    formatDateTimeVN(p.started_at),
    formatDateTimeVN(p.submitted_at),
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `ket-qua-duoi-hinh-bat-chu-ce-${dateStamp}.csv`
  );
}

export function exportParticipantsToExcel(participants: AdminParticipant[]): void {
  const headers = [
    'Hạng',
    'Họ tên / Nickname',
    'Mã thành viên',
    'Trạng thái',
    'Điểm số',
    'Tổng số câu',
    'Thời gian (giây)',
    'Thời gian (mm:ss)',
    'Bắt đầu lúc',
    'Nộp bài lúc',
  ];

  const headerCells = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('');

  const dataRows = participants
    .map((p) => {
      const cells = [
        { type: p.rank != null ? 'Number' : 'String', val: p.rank ?? '' },
        { type: 'String', val: p.player_name },
        { type: 'String', val: p.member_code ?? '' },
        { type: 'String', val: p.status === 'submitted' ? 'Đã nộp' : 'Đang làm' },
        { type: 'Number', val: p.score },
        { type: 'Number', val: p.total_questions },
        {
          type: p.duration_ms != null ? 'Number' : 'String',
          val: p.duration_ms != null ? Number((p.duration_ms / 1000).toFixed(1)) : '',
        },
        { type: 'String', val: formatDurationCompact(p.duration_ms) },
        { type: 'String', val: formatDateTimeVN(p.started_at) },
        { type: 'String', val: formatDateTimeVN(p.submitted_at) },
      ];
      return `<Row>${cells
        .map(
          (c) => `<Cell><Data ss:Type="${c.type}">${escapeXml(c.val)}</Data></Cell>`
        )
        .join('')}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="header">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#037EF3" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="KetQuaDuoiHinhBatChu">
    <Table>
      <Row>${headerCells}</Row>
      ${dataRows}
    </Table>
  </Worksheet>
</Workbook>`;

  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' }),
    `ket-qua-duoi-hinh-bat-chu-ce-${dateStamp}.xls`
  );
}
