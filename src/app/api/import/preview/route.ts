import { NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { parseStructuredPdfText } from '@/lib/pdf-parser';

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') ?? '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: 'Debes adjuntar un archivo PDF' },
          { status: 400 }
        );
      }
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        return NextResponse.json(
          { error: 'El archivo debe tener extensión .pdf' },
          { status: 400 }
        );
      }

      const uint8 = new Uint8Array(await file.arrayBuffer());
      const { text } = await extractText(uint8, { mergePages: false });
      const pages = Array.isArray(text) ? text : [String(text ?? '')];
      const fallbackTitle = file.name
        .replace(/\.pdf$/i, '')
        .replace(/[_-]+/g, ' ');
      const parsed = parseStructuredPdfText(pages, fallbackTitle);

      return NextResponse.json(parsed);
    }

    const body = (await request.json().catch(() => ({}))) as {
      text?: string;
      title?: string;
    };
    const rawText = body.text?.trim() ?? '';
    if (!rawText) {
      return NextResponse.json(
        { error: 'Pega el texto del apunte para analizarlo' },
        { status: 400 }
      );
    }

    const customTitle = body.title?.trim();
    const parsed = parseStructuredPdfText(
      [rawText],
      customTitle || 'Apunte importado'
    );
    if (customTitle) {
      parsed.title = customTitle;
    }

    return NextResponse.json(parsed);
  } catch (error) {
    console.error('POST /api/import/preview error:', error);
    return NextResponse.json(
      { error: 'No se pudo analizar el contenido' },
      { status: 500 }
    );
  }
}
