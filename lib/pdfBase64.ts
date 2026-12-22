// Normalizacao do PDF antes de mandar para a API.
//
// Caso real de campo: o laboratorio Purilub gera o laudo pelo "Acrobat
// PDFMaker para Excel" e o arquivo sai com BOM de UTF-8 (EF BB BF) antes do
// cabecalho %PDF. Acrobat, Chrome e poppler toleram — procuram o cabecalho
// nos primeiros bytes. A API da Anthropic nao: exige que os quatro primeiros
// bytes sejam %PDF e recusa o arquivo inteiro com
// "The first four bytes of a PDF file must be %PDF".
//
// O laudo e valido e o usuario nao tem como saber disso. Entao o conserto e
// aqui: corta o que vier antes do cabecalho e segue. So e erro quando nao ha
// cabecalho nenhum.

const CABECALHO = Buffer.from('%PDF')

// A tolerancia da propria especificacao do PDF: o cabecalho pode estar ate
// 1024 bytes do inicio. Alem disso, um "%PDF" encontrado e conteudo do
// arquivo (um PDF anexado dentro de outro), nao o cabecalho dele.
const LIMITE_BUSCA = 1024

export interface PdfNormalizado {
  base64: string
  erro: string | null
  cortouBytes: number
}

export function normalizarPdfBase64(pdf_base64: string): PdfNormalizado {
  let buf: Buffer
  try {
    buf = Buffer.from(pdf_base64, 'base64')
  } catch {
    return { base64: pdf_base64, erro: 'Nao foi possivel ler o arquivo enviado.', cortouBytes: 0 }
  }

  if (buf.length === 0) {
    return {
      base64: pdf_base64,
      cortouBytes: 0,
      erro: 'O arquivo chegou vazio. Se ele estiver no OneDrive ou no Google Drive marcado como "disponivel online", baixe para o computador antes de importar.',
    }
  }

  const inicio = buf.subarray(0, LIMITE_BUSCA).indexOf(CABECALHO)

  if (inicio === -1) {
    return {
      base64: pdf_base64,
      cortouBytes: 0,
      erro: 'O arquivo nao e um PDF legivel: o cabecalho %PDF nao foi encontrado. Confira se ele abre normalmente e se a extensao nao foi trocada.',
    }
  }

  if (inicio === 0) return { base64: pdf_base64, erro: null, cortouBytes: 0 }

  return {
    base64: buf.subarray(inicio).toString('base64'),
    erro: null,
    cortouBytes: inicio,
  }
}
