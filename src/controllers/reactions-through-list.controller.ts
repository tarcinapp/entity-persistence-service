import { inject } from '@loopback/context';
import {
  Count,
  CountSchema,
  Filter,
  FilterBuilder,
  Options,
  repository,
  Where,
} from '@loopback/repository';
import {
  del,
  get,
  getModelSchemaRef,
  param,
  patch,
  post,
  requestBody,
  Request,
  RestBindings,
} from '@loopback/rest';
import { transactional } from '../decorators';
import { sanitizeFilterFields } from '../extensions/utils/filter-helper';
import { Set, SetFilterBuilder } from '../extensions/utils/set-helper';
import { ListReaction, HttpErrorResponse } from '../models';
import {
  STRICTLY_INTERNAL_FIELDS,
  UPDATE_EXCLUDED_FIELDS,
  StrictlyInternalFields,
  UpdateExcludedFields,
  ALWAYS_HIDDEN_FIELDS,
} from '../models/base-types/unmodifiable-common-fields';
import { CustomReactionThroughListRepository } from '../repositories/custom/custom-reaction-through-list.repository';
import { LoggingService } from '../services/logging.service';

export class ReactionsThroughListController {
  constructor(
    @repository(CustomReactionThroughListRepository)
    protected reactionRepository: CustomReactionThroughListRepository,
    @inject('services.LoggingService')
    private logger: LoggingService,
    @inject(RestBindings.Http.REQUEST)
    private req: Request,
  ) {}

  @get('/lists/{id}/reactions', {
    operationId: 'findReactionsByListId',
    responses: {
      '200': {
        description: 'Array of ListReaction model instances',
        content: {
          'application/json': {
            schema: {
              type: 'array',
              items: getModelSchemaRef(ListReaction, {
                includeRelations: true,
                exclude: ALWAYS_HIDDEN_FIELDS as (keyof ListReaction)[],
              }),
            },
          },
        },
      },
      '404': {
        description: 'List not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '400': {
        description: 'Bad request - malformed filter or query parameter',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '500': {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async find(
    @param.path.string('id') id: string,
    @param.query.object('set') set?: Set,
    @param.query.object('filter') filter?: Filter<ListReaction>,
  ): Promise<ListReaction[]> {
    // Set the source list ID in the repository
    this.reactionRepository.sourceListId = id;

    if (set) {
      filter = new SetFilterBuilder<ListReaction>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.reactionRepository.find(filter);
  }

  @transactional()
  @post('/lists/{id}/reactions', {
    operationId: 'createReactionByListId',
    responses: {
      '200': {
        description: 'ListReaction model instance',
        content: {
          'application/json': {
            schema: getModelSchemaRef(ListReaction, {
              exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof ListReaction)[],
            }),
          },
        },
      },
      '429': {
        description: 'List reaction limit is exceeded',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '409': {
        description: 'List reaction already exists.',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '422': {
        description: 'Unprocessable entity',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '404': {
        description: 'List not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '400': {
        description: 'Bad request - malformed filter or query parameter',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '500': {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async create(
    @param.path.string('id') id: string,
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(ListReaction, {
            title: 'NewListReactionByList',
            exclude: [
              ...STRICTLY_INTERNAL_FIELDS,
              '_listId',
              '_children',
            ] as (keyof ListReaction)[],
            includeRelations: false,
          }),
        },
      },
    })
    listReaction: Omit<ListReaction, StrictlyInternalFields | '_listId'>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<ListReaction> {
    const idempotencyKey = this.req.headers['x-idempotency-key'];
    if (idempotencyKey) {
      options = { ...options, idempotencyKey: String(idempotencyKey) };
    }
    // Set the source list ID in the repository
    this.reactionRepository.sourceListId = id;

    return this.reactionRepository.create(listReaction, options);
  }

  @transactional()
  @patch('/lists/{id}/reactions', {
    operationId: 'updateReactionsByListId',
    responses: {
      '200': {
        description: 'ListReaction PATCH success count',
        content: { 'application/json': { schema: CountSchema } },
      },
      '404': {
        description: 'List not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '400': {
        description: 'Bad request - malformed filter or query parameter',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '500': {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async patch(
    @param.path.string('id') id: string,
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(ListReaction, {
            title: 'PartialListReaction',
            partial: true,
            exclude: [
              ...UPDATE_EXCLUDED_FIELDS,
              '_listId',
              '_children',
              '_parents',
            ] as (keyof ListReaction)[],
            includeRelations: false,
          }),
        },
      },
    })
    listReaction: Omit<ListReaction, UpdateExcludedFields | '_listId'>,
    @param.query.object('set') set?: Set,
    @param.query.object('where') where?: Where<ListReaction>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<Count> {
    // Set the source list ID in the repository
    this.reactionRepository.sourceListId = id;

    const filterBuilder = new FilterBuilder<ListReaction>();

    if (where) {
      filterBuilder.where(where);
    }

    let filter = filterBuilder.build();

    if (set) {
      filter = new SetFilterBuilder<ListReaction>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.reactionRepository.updateAll(
      listReaction,
      filter.where,
      options,
    );
  }

  @transactional()
  @del('/lists/{id}/reactions', {
    operationId: 'deleteReactionsByListId',
    responses: {
      '200': {
        description: 'ListReaction DELETE success count',
        content: { 'application/json': { schema: CountSchema } },
      },
      '404': {
        description: 'List not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '400': {
        description: 'Bad request - malformed filter or query parameter',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
      '500': {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getModelSchemaRef(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async delete(
    @param.path.string('id') id: string,
    @param.query.object('set') set?: Set,
    @param.query.object('where') where?: Where<ListReaction>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<Count> {
    // Set the source list ID in the repository
    this.reactionRepository.sourceListId = id;

    const filterBuilder = new FilterBuilder<ListReaction>();

    if (where) {
      filterBuilder.where(where);
    }

    let filter = filterBuilder.build();

    if (set) {
      filter = new SetFilterBuilder<ListReaction>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.reactionRepository.deleteAll(filter.where, options);
  }
}
