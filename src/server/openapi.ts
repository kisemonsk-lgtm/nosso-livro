import { z } from 'zod';
import {
  albumCreateSchema,
  albumTrackAddSchema,
  albumTrackUpdateSchema,
  albumUpdateSchema,
  assetCommitSchema,
  assetPresignSchema,
  bookComposeSchema,
  draftPutSchema,
  letterCreateSchema,
  letterUpdateSchema,
  musicReorderSchema,
  personCreateSchema,
  personUpdateSchema,
  purgeAlbumSchema,
  reorderSchema,
  reportCreateSchema,
  reportUpdateSchema,
  retentionRunSchema,
  spreadCreateSchema,
  spreadUpdateSchema,
  writingRequestSchema,
} from './schemas';

type Json = Record<string, unknown>;

function toJsonSchema(schema: z.ZodType): Json {
  const json = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io: 'input',
    unrepresentable: 'any',
  }) as Json;
  delete json.$schema;
  return json;
}

function idParam(name = 'id'): Json {
  return { name, in: 'path', required: true, schema: { type: 'string' } };
}

const errorResponse: Json = {
  description: 'Erro. Tokens inválidos devolvem sempre o mesmo 404.',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['error', 'message'],
        properties: {
          error: { type: 'string' },
          message: { type: 'string' },
          details: {},
        },
      },
    },
  },
};

const noContent: Json = { description: 'Sem conteúdo.' };

const jsonBody = (schema: z.ZodType): Json => ({
  required: true,
  content: { 'application/json': { schema: toJsonSchema(schema) } },
});

const editSecurity = [{ bearerAuth: [] }];

const maintenanceKeyParam: Json = {
  name: 'x-maintenance-key',
  in: 'header',
  required: true,
  schema: { type: 'string', minLength: 32 },
  description: 'Segredo de manutenção configurado em MAINTENANCE_SECRET.',
};

function editOperation(options: {
  summary: string;
  requestSchema?: z.ZodType;
  responses?: Json;
  extraParams?: Json[];
  idempotency?: boolean;
  pathParam?: string;
  tags?: string[];
}): Json {
  const parameters = [idParam(options.pathParam ?? 'id'), ...(options.extraParams ?? [])];
  if (options.idempotency) {
    parameters.push({
      name: 'Idempotency-Key',
      in: 'header',
      required: false,
      schema: { type: 'string', minLength: 8, maxLength: 128 },
    });
  }

  return {
    summary: options.summary,
    ...(options.tags ? { tags: options.tags } : {}),
    security: editSecurity,
    parameters,
    ...(options.requestSchema ? { requestBody: jsonBody(options.requestSchema) } : {}),
    responses: options.responses ?? {
      200: { description: 'OK', content: { 'application/json': { schema: { type: 'object' } } } },
      404: errorResponse,
      422: errorResponse,
      429: errorResponse,
    },
  };
}

export function buildOpenApiDocument(publicUrl: string): Json {
  const base = publicUrl.replace(/\/+$/, '');

  return {
    openapi: '3.1.0',
    info: {
      title: 'Nosso Livro API',
      version: '0.1.0',
      description:
        'Criação, edição e publicação de álbuns. Identidade por tokens opacos; ' +
        'nenhum endpoint exige conta. Tokens inválidos, expirados ou de álbuns ' +
        'apagados retornam o mesmo 404.',
    },
    servers: [{ url: base }],
    tags: [
      { name: 'Álbuns', description: 'Ciclo de vida do álbum' },
      { name: 'Conteúdo', description: 'Pessoas, spreads e cartas' },
      { name: 'Livro', description: 'Pré-visualização e composição do livro' },
      { name: 'Retrospectiva', description: 'Linha do tempo e estatísticas do álbum' },
      { name: 'Escrita', description: 'Sugestões de texto com revisão obrigatória' },
      { name: 'Wizard', description: 'Fluxo guiado de criação e retomada do álbum' },
      { name: 'Publicação', description: 'Status, rotação e despublicação do link' },
      { name: 'Exportação', description: 'Manifesto, arquivo ZIP e impressão do livro' },
      { name: 'Confiança', description: 'Denúncias, retenção, auditoria e manutenção' },
      { name: 'Música', description: 'Catálogo curado e trilha do álbum' },
      { name: 'Mídia', description: 'Upload direto, variantes e estados do asset' },
      { name: 'Rascunho', description: 'Autosave por cookie httpOnly' },
      { name: 'Público', description: 'Leitura do álbum publicado' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'editToken devolvido uma única vez na criação do álbum.',
        },
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'livro_draft',
          description: 'DraftToken httpOnly emitido por GET /api/v1/draft.',
        },
      },
    },
    paths: {
      '/api/v1/albums': {
        post: {
          tags: ['Álbuns'],
          summary: 'Cria um álbum em rascunho e devolve o editToken',
          parameters: [
            {
              name: 'Idempotency-Key',
              in: 'header',
              required: false,
              schema: { type: 'string', minLength: 8, maxLength: 128 },
            },
          ],
          requestBody: jsonBody(albumCreateSchema),
          responses: {
            201: {
              description: 'Criado. O editToken aparece só aqui.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            200: { description: 'Replay idempotente.' },
            422: errorResponse,
            429: errorResponse,
          },
        },
      },
      '/api/v1/albums/{id}': {
        get: editOperation({
          summary: 'Lê o álbum para edição',
          responses: {
            200: {
              description: 'Álbum.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
          },
        }),
        patch: editOperation({
          summary: 'Atualiza título, locale, tema ou settings',
          requestSchema: albumUpdateSchema,
        }),
        delete: editOperation({
          summary: 'Apaga o álbum (soft delete)',
          responses: { 204: noContent, 404: errorResponse },
        }),
      },
      '/api/v1/albums/{id}/publish': {
        post: editOperation({
          summary: 'Publica e devolve o publicToken uma única vez',
          responses: {
            200: {
              description: 'Publicado.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/unpublish': {
        post: editOperation({ summary: 'Despublica e invalida o link atual' }),
      },
      '/api/v1/albums/{id}/publication': {
        get: editOperation({
          tags: ['Publicação'],
          summary: 'Lê o status da publicação: link ativo, validade e conteúdo pronto',
          responses: {
            200: {
              description: 'Status da publicação.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/publish/rotate': {
        post: editOperation({
          tags: ['Publicação'],
          summary: 'Gera um novo link público e invalida o anterior',
          responses: {
            200: {
              description: 'Novo publicToken, devolvido uma única vez.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/export': {
        get: editOperation({
          tags: ['Exportação'],
          summary: 'Monta o manifesto do livro para arquivo e impressão',
          responses: {
            200: {
              description: 'Manifesto com álbum, spreads, pessoas, cartas e arquivos previstos.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/export/archive': {
        get: editOperation({
          tags: ['Exportação'],
          summary: 'Baixa um ZIP com manifesto, texto, fotos processadas e clipes',
          responses: {
            200: {
              description: 'Arquivo ZIP do livro.',
              content: {
                'application/zip': { schema: { type: 'string', format: 'binary' } },
              },
            },
            404: errorResponse,
            413: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/people': {
        post: editOperation({ summary: 'Adiciona uma pessoa', requestSchema: personCreateSchema }),
      },
      '/api/v1/albums/{id}/people/{personId}': {
        patch: editOperation({
          summary: 'Atualiza uma pessoa',
          requestSchema: personUpdateSchema,
          extraParams: [idParam('personId')],
        }),
        delete: editOperation({
          summary: 'Remove uma pessoa',
          extraParams: [idParam('personId')],
          responses: { 204: noContent, 404: errorResponse },
        }),
      },
      '/api/v1/albums/{id}/spreads': {
        post: editOperation({ summary: 'Adiciona um spread', requestSchema: spreadCreateSchema }),
      },
      '/api/v1/albums/{id}/spreads/{spreadId}': {
        patch: editOperation({
          summary: 'Atualiza um spread',
          requestSchema: spreadUpdateSchema,
          extraParams: [idParam('spreadId')],
        }),
        delete: editOperation({
          summary: 'Remove um spread',
          extraParams: [idParam('spreadId')],
          responses: { 204: noContent, 404: errorResponse },
        }),
      },
      '/api/v1/albums/{id}/spreads/reorder': {
        post: editOperation({
          summary: 'Reordena todos os spreads do álbum',
          requestSchema: reorderSchema,
        }),
      },
      '/api/v1/albums/{id}/letters': {
        post: editOperation({ summary: 'Adiciona uma carta', requestSchema: letterCreateSchema }),
      },
      '/api/v1/albums/{id}/letters/{letterId}': {
        patch: editOperation({
          summary: 'Atualiza uma carta',
          requestSchema: letterUpdateSchema,
          extraParams: [idParam('letterId')],
        }),
        delete: editOperation({
          summary: 'Remove uma carta',
          extraParams: [idParam('letterId')],
          responses: { 204: noContent, 404: errorResponse },
        }),
      },
      '/api/v1/albums/{id}/retrospective': {
        get: editOperation({
          tags: ['Retrospectiva'],
          summary: 'Gera a retrospectiva a partir de fotos, cartas e músicas',
          responses: {
            200: {
              description: 'Estatísticas, resumo, destaques e linha do tempo.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/writing': {
        post: editOperation({
          tags: ['Escrita'],
          summary: 'Sugere dedicatória, carta ou legenda a partir das notas do criador',
          requestSchema: writingRequestSchema,
          responses: {
            200: {
              description: 'Sugestão revisável, provedor, modelo, uso e cota diária.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            422: errorResponse,
            429: errorResponse,
            502: errorResponse,
            503: errorResponse,
            504: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/wizard': {
        get: editOperation({
          tags: ['Wizard'],
          summary: 'Lê o estado do wizard: passos, bloqueios, avisos e progresso',
          responses: {
            200: {
              description: 'Passo atual, progresso, pessoas, cartas e contagens.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/wizard/complete': {
        post: editOperation({
          tags: ['Wizard'],
          summary: 'Conclui a criação quando todos os passos estão sem bloqueios',
          responses: {
            200: {
              description: 'Wizard concluído, com marcador em album.settings.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            409: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/book': {
        get: editOperation({
          summary: 'Pré-visualiza o livro salvo ou compõe a partir de fotos e cartas',
          responses: {
            200: {
              description: 'Livro com spreads, avisos e URLs assinadas.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/book/compose': {
        post: editOperation({
          summary: 'Aplica a composição, criando spreads e cartas',
          requestSchema: bookComposeSchema,
          responses: {
            200: {
              description: 'Livro persistido e contagem do que foi criado.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            409: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/music': {
        get: {
          tags: ['Música'],
          summary: 'Lista o catálogo curado de faixas ativas',
          responses: {
            200: {
              description: 'Faixas do catálogo com licença e duração.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            429: errorResponse,
          },
        },
      },
      '/api/v1/albums/{id}/music': {
        get: editOperation({
          tags: ['Música'],
          summary: 'Lista a trilha do álbum com clipes assinados',
          responses: {
            200: {
              description: 'Faixas escolhidas, com clipe de até 30 s.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
          },
        }),
        post: editOperation({
          tags: ['Música'],
          summary: 'Adiciona uma faixa do catálogo ou um áudio enviado',
          requestSchema: albumTrackAddSchema,
          responses: {
            201: {
              description: 'Faixa adicionada e clipe gerado.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            409: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/music/reorder': {
        post: editOperation({
          tags: ['Música'],
          summary: 'Reordena a trilha do álbum',
          requestSchema: musicReorderSchema,
          responses: {
            200: {
              description: 'Trilha na nova ordem.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/music/{albumTrackId}': {
        patch: editOperation({
          tags: ['Música'],
          summary: 'Ajusta o trecho, ganho ou fades de uma faixa',
          extraParams: [idParam('albumTrackId')],
          requestSchema: albumTrackUpdateSchema,
          responses: {
            200: {
              description: 'Faixa atualizada; o clipe é regenerado quando o trecho muda.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        }),
        delete: editOperation({
          tags: ['Música'],
          summary: 'Remove uma faixa do álbum e apaga o clipe',
          extraParams: [idParam('albumTrackId')],
          responses: { 200: noContent, 404: errorResponse, 429: errorResponse },
        }),
      },
      '/api/v1/albums/{id}/assets': {
        get: editOperation({
          summary: 'Lista os assets do álbum com estado e variantes assinadas',
          responses: {
            200: {
              description: 'Assets do álbum.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
          },
        }),
      },
      '/api/v1/assets/presign': {
        post: {
          tags: ['Mídia'],
          summary: 'Cria o asset e devolve uma URL PUT assinada',
          security: editSecurity,
          requestBody: jsonBody(assetPresignSchema),
          responses: {
            201: {
              description: 'Asset pendente e destino do upload.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            409: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        },
      },
      '/api/v1/assets/{assetId}': {
        get: editOperation({
          summary: 'Lê um asset pelo id com URLs assinadas das variantes',
          pathParam: 'assetId',
          responses: {
            200: {
              description: 'Asset.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
          },
        }),
      },
      '/api/v1/assets/{assetId}/commit': {
        post: editOperation({
          summary: 'Valida o objeto enviado e enfileira o processamento',
          pathParam: 'assetId',
          requestSchema: assetCommitSchema,
          responses: {
            200: {
              description: 'Asset validado e na fila.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/assets/{assetId}/retry': {
        post: editOperation({
          summary: 'Reenfileira um asset que falhou',
          pathParam: 'assetId',
          responses: {
            200: {
              description: 'Asset reenfileirado.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/draft': {
        get: {
          tags: ['Rascunho'],
          summary: 'Lê ou cria o rascunho do cookie',
          security: [{ cookieAuth: [] }],
          responses: {
            200: {
              description: 'Rascunho.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
          },
        },
        put: {
          tags: ['Rascunho'],
          summary: 'Salva o rascunho com controle de revisão',
          security: [{ cookieAuth: [] }],
          requestBody: jsonBody(draftPutSchema),
          responses: {
            200: { description: 'Salvo.' },
            404: errorResponse,
            409: errorResponse,
          },
        },
      },
      '/api/v1/publications/{token}': {
        get: {
          tags: ['Público'],
          summary: 'Lê o livro publicado com spreads assinados, pessoas e aviso de IA',
          parameters: [idParam('token')],
          responses: {
            200: {
              description: 'Publicação com livro, pessoas e avisos.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        },
      },
      '/api/v1/publications/{token}/report': {
        post: {
          tags: ['Confiança'],
          summary: 'Denuncia conteúdo de um livro publicado sem identificar quem denunciou',
          parameters: [idParam('token')],
          requestBody: jsonBody(reportCreateSchema),
          responses: {
            201: {
              description: 'Denúncia registrada; devolve protocolo, motivo e status OPEN.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        },
      },
      '/api/v1/albums/{id}/reports': {
        get: editOperation({
          tags: ['Confiança'],
          summary: 'Lista as denúncias do álbum para o criador',
          responses: {
            200: {
              description: 'Denúncias com contagens por status.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/reports/{reportId}': {
        patch: editOperation({
          tags: ['Confiança'],
          summary: 'Move a denúncia para em análise, resolvida ou arquivada',
          extraParams: [idParam('reportId')],
          requestSchema: reportUpdateSchema,
          responses: {
            200: {
              description: 'Denúncia atualizada; pode despublicar o livro em seguida.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            409: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/audit': {
        get: editOperation({
          tags: ['Confiança'],
          summary: 'Lista os eventos de auditoria do álbum',
          responses: {
            200: {
              description: 'Eventos recentes, sem dados sensíveis.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/albums/{id}/purge': {
        post: editOperation({
          tags: ['Confiança'],
          summary: 'Exclui o álbum definitivamente após confirmar o slug',
          requestSchema: purgeAlbumSchema,
          responses: {
            200: {
              description: 'Álbum, mídia e variantes apagados; auditoria preservada.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            422: errorResponse,
            429: errorResponse,
          },
        }),
      },
      '/api/v1/maintenance/retention': {
        get: {
          tags: ['Confiança'],
          summary: 'Mostra o plano de retenção sem apagar nada',
          parameters: [maintenanceKeyParam],
          responses: {
            200: {
              description: 'Plano com álbuns, assets, rascunhos e objetos.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
            503: errorResponse,
          },
        },
        post: {
          tags: ['Confiança'],
          summary: 'Executa a retenção (ou simula com dryRun)',
          parameters: [maintenanceKeyParam],
          requestBody: jsonBody(retentionRunSchema),
          responses: {
            200: {
              description: 'Resultado da retenção com avisos de storage.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            422: errorResponse,
            429: errorResponse,
            503: errorResponse,
          },
        },
      },
      '/api/v1/maintenance/observability': {
        get: {
          tags: ['Confiança'],
          summary: 'Retrato de contagens, retenção e auditoria recente',
          parameters: [maintenanceKeyParam],
          responses: {
            200: {
              description: 'Snapshot operacional sem segredos.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
            429: errorResponse,
            503: errorResponse,
          },
        },
      },
      '/api/v1/public/{token}': {
        get: {
          tags: ['Público'],
          summary: 'Lê um álbum publicado pelo publicToken',
          parameters: [idParam('token')],
          responses: {
            200: {
              description: 'Álbum público.',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            404: errorResponse,
          },
        },
      },
    },
  };
}
