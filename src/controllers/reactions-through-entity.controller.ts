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
import { EntityReaction, HttpErrorResponse } from '../models';
import {
  STRICTLY_INTERNAL_FIELDS,
  UPDATE_EXCLUDED_FIELDS,
  StrictlyInternalFields,
  UpdateExcludedFields,
  ALWAYS_HIDDEN_FIELDS,
} from '../models/base-types/unmodifiable-common-fields';
import { CustomReactionThroughEntityRepository } from '../repositories/custom/custom-reaction-through-entity.repository';
import { LoggingService } from '../services/logging.service';

export class ReactionsThroughEntityController {
  constructor(
    @repository(CustomReactionThroughEntityRepository)
    protected reactionRepository: CustomReactionThroughEntityRepository,
    @inject('services.LoggingService')
    private logger: LoggingService,
    @inject(RestBindings.Http.REQUEST)
    private req: Request,
  ) {}

  @get('/entities/{id}/reactions', {
    operationId: 'findReactionsByEntityId',
    responses: {
      '200': {
        description: 'Array of EntityReaction model instances',
        content: {
          'application/json': {
            schema: {
              type: 'array',
              items: getModelSchemaRef(EntityReaction, {
                includeRelations: true,
                exclude: ALWAYS_HIDDEN_FIELDS as (keyof EntityReaction)[],
              }),
            },
          },
        },
      },
      '404': {
        description: 'Entity not found',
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
    @param.query.object('filter') filter?: Filter<EntityReaction>,
  ): Promise<EntityReaction[]> {
    // Set the source entity ID in the repository
    this.reactionRepository.sourceEntityId = id;

    if (set) {
      filter = new SetFilterBuilder<EntityReaction>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.reactionRepository.find(filter);
  }

  @transactional()
  @post('/entities/{id}/reactions', {
    operationId: 'createReactionByEntityId',
    responses: {
      '200': {
        description: 'EntityReaction model instance',
        content: {
          'application/json': {
            schema: getModelSchemaRef(EntityReaction, {
              exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof EntityReaction)[],
            }),
          },
        },
      },
      '429': {
        description: 'Reaction limit is exceeded',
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
        description: 'Reaction already exists.',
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
        description: 'Entity not found',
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
          schema: getModelSchemaRef(EntityReaction, {
            title: 'NewReactionInEntity',
            exclude: [...STRICTLY_INTERNAL_FIELDS, '_children'] as (keyof EntityReaction)[],
            includeRelations: false,
            optional: ['_entityId'],
          }),
        },
      },
    })
    reaction: Omit<EntityReaction, StrictlyInternalFields>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<EntityReaction> {
    const idempotencyKey = this.req.headers['x-idempotency-key'];
    if (idempotencyKey) {
      options = { ...options, idempotencyKey: String(idempotencyKey) };
    }
    // Set the source entity ID in the repository
    this.reactionRepository.sourceEntityId = id;

    return this.reactionRepository.create(reaction, options);
  }

  @transactional()
  @patch('/entities/{id}/reactions', {
    operationId: 'updateReactionsByEntityId',
    responses: {
      '200': {
        description: 'Entity.Reaction PATCH success count',
        content: { 'application/json': { schema: CountSchema } },
      },
      '404': {
        description: 'Entity not found',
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
  async updateAll(
    @param.path.string('id') id: string,
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(EntityReaction, {
            title: 'PatchReactionInEntity',
            partial: true,
            exclude: [...UPDATE_EXCLUDED_FIELDS, '_children', '_parents'] as (keyof EntityReaction)[],
            includeRelations: false,
          }),
        },
      },
    })
    reaction: Partial<EntityReaction>,
    @param.query.object('set') set?: Set,
    @param.query.object('where') where?: Where<EntityReaction>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<Count> {
    // Set the source entity ID in the repository
    this.reactionRepository.sourceEntityId = id;

    const filterBuilder = new FilterBuilder<EntityReaction>();

    if (where) {
      filterBuilder.where(where);
    }

    let filter = filterBuilder.build();

    if (set) {
      filter = new SetFilterBuilder<EntityReaction>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.reactionRepository.updateAll(reaction, filter.where, options);
  }

  @transactional()
  @del('/entities/{id}/reactions', {
    operationId: 'deleteReactionsByEntityId',
    responses: {
      '200': {
        description: 'Entity.Reaction DELETE success count',
        content: { 'application/json': { schema: CountSchema } },
      },
      '404': {
        description: 'Entity not found',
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
  async deleteAll(
    @param.path.string('id') id: string,
    @param.query.object('set') set?: Set,
    @param.query.object('where') where?: Where<EntityReaction>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<Count> {
    // Set the source entity ID in the repository
    this.reactionRepository.sourceEntityId = id;

    const filterBuilder = new FilterBuilder<EntityReaction>();

    if (where) {
      filterBuilder.where(where);
    }

    let filter = filterBuilder.build();

    if (set) {
      filter = new SetFilterBuilder<EntityReaction>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.reactionRepository.deleteAll(filter.where, options);
  }
}
