const { Readable, Transform } = require('stream');

function escapeCsvValue(value) {
  if (value === null || value === undefined) {
    return '';
  }

  let str = String(value);

  // Neutralize spreadsheet formula injection (CSV injection).
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function createCsvTransformStream(columns) {
  let headerSent = false;

  return new Transform({
    writableObjectMode: true,
    transform(row, encoding, callback) {
      try {
        let output = '';
        if (!headerSent) {
          output += `${columns.map((col) => escapeCsvValue(col.header)).join(',')}\r\n`;
          headerSent = true;
        }
        const line = columns
          .map((col) => escapeCsvValue(typeof col.value === 'function' ? col.value(row) : row[col.key]))
          .join(',');
        output += `${line}\r\n`;
        callback(null, output);
      } catch (err) {
        callback(err);
      }
    },
    flush(callback) {
      if (!headerSent) {
        this.push(`${columns.map((col) => escapeCsvValue(col.header)).join(',')}\r\n`);
      }
      callback();
    },
  });
}

function sanitizeDownloadFilename(filename) {
  return String(filename || 'report.csv').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function streamRowsAsCsv(res, filename, columns, rows) {
  const safeFilename = sanitizeDownloadFilename(filename);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const source = Readable.from(rows);
  const csvTransform = createCsvTransformStream(columns);

  source.on('error', (err) => {
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: { message: 'Failed to generate CSV report' },
      });
    } else {
      res.destroy(err);
    }
  });

  csvTransform.on('error', (err) => {
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: { message: 'Failed to stream CSV report' },
      });
    } else {
      res.destroy(err);
    }
  });

  source.pipe(csvTransform).pipe(res);
}

module.exports = {
  escapeCsvValue,
  createCsvTransformStream,
  streamRowsAsCsv,
};
