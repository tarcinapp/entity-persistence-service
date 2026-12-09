import { inject } from '@loopback/context';
import {
  Count,
  CountSchema,
  Filter,
  FilterBuilder,
  FilterExcludingWhere,
  Options,
  repository,
  Where,
} from '@loopback/repository';
import {
  del,
  get,
  getJsonSchema,
  getModelSchemaRef,
  param,
  patch,
  post,
  put,
  requestBody,
  RestBindings,
  Request,
} from '@loopback/rest';
import { transactional } from '../decorators';
import { processIncludes } from '../extensions/types/sets-in-inclusions';
import { processLookups } from '../extensions/types/sets-in-lookups';
import { sanitizeFilterFields } from '../extensions/utils/filter-helper';
import { Set, SetFilterBuilder } from '../extensions/utils/set-helper';
import { GenericEntity, HttpErrorResponse } from '../models';
import {
  ALWAYS_HIDDEN_FIELDS,
  STRICTLY_INTERNAL_FIELDS,
  UPDATE_EXCLUDED_FIELDS,
  StrictlyInternalFields,
  UpdateExcludedFields,
} from '../models/base-types/unmodifiable-common-fields';
import { getFilterSchemaFor } from '../openapi/filter-schemas';
import { EntityRepository } from '../repositories';
import { LoggingService } from '../services/logging.service';

export class EntitiesController {
  constructor(
    @repository(EntityRepository)
    public entityRepository: EntityRepository,
    @inject(RestBindings.Http.REQUEST) private req: Request,
    @inject('services.LoggingService') private logger: LoggingService,
  ) {}

  @post('/entities', {
    operationId: 'createEntity',
    responses: {
      '200': {
        description: 'Entity model instance',
        content: {
          'application/json': {
            schema: getModelSchemaRef(GenericEntity, {
              exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof GenericEntity)[],
            }),
          },
        },
      },
      '429': {
        description: 'Entity limit is exceeded',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
      '409': {
        description: 'Entity name already exists.',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  @transactional()
  async create(
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(GenericEntity, {
            title: 'NewEntity',
            exclude: [...STRICTLY_INTERNAL_FIELDS, '_children'] as (keyof GenericEntity)[],
            includeRelations: false,
          }),
        },
      },
    })
    entity: Omit<GenericEntity, StrictlyInternalFields>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<GenericEntity> {
    const idempotencyKey = this.req.headers['x-idempotency-key'];
    if (idempotencyKey) {
      options = { ...options, idempotencyKey: String(idempotencyKey) };
    }
    return this.entityRepository.create(entity, options);
  }

  @get('/entities/count', {
    operationId: 'countEntities',
    responses: {
      '200': {
        description: 'Entity model count',
        content: { 'application/json': { schema: CountSchema } },
      },
      '400': {
        description: 'Bad request - malformed filter or query parameter',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async count(
    @param.query.object('set') set?: Set,
    @param.where(GenericEntity) where?: Where<GenericEntity>,
  ): Promise<Count> {
    const filterBuilder = new FilterBuilder<GenericEntity>();

    if (where) {
      filterBuilder.where(where);
    }

    let filter = filterBuilder.build();

    if (set) {
      filter = new SetFilterBuilder<GenericEntity>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.entityRepository.count(filter.where);
  }

  @get('/entities', {
    operationId: 'findEntities',
    responses: {
      '200': {
        description: 'Array of Entity model instances',
        content: {
          'application/json': {
            schema: {
              type: 'array',
              items: getModelSchemaRef(GenericEntity, {
                includeRelations: true,
                exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof GenericEntity)[],
              }),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async find(
    @param.query.object('set') set?: Set,
    @param.query.object('filter', getFilterSchemaFor(GenericEntity))
    filter?: Filter<GenericEntity>,
  ): Promise<GenericEntity[]> {
    if (set) {
      filter = new SetFilterBuilder<GenericEntity>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);
    processIncludes<GenericEntity>(filter);
    processLookups<GenericEntity>(filter);

    return this.entityRepository.find(filter);
  }

  @transactional()
  @patch('/entities', {
    operationId: 'updateEntities',
    responses: {
      '200': {
        description: 'Entity PATCH success count',
        content: { 'application/json': { schema: CountSchema } },
      },
      '400': {
        description: 'Bad request - malformed filter or query parameter',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async updateAll(
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(GenericEntity, {
            title: 'PartialEntity',
            partial: true,
            exclude: [...UPDATE_EXCLUDED_FIELDS, '_children', '_parents'] as (keyof GenericEntity)[],
            includeRelations: false,
          }),
        },
      },
    })
    entity: Omit<GenericEntity, UpdateExcludedFields>,
    @param.query.object('set') set?: Set,
    @param.where(GenericEntity) where?: Where<GenericEntity>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<Count> {
    const filterBuilder = new FilterBuilder<GenericEntity>();

    if (where) {
      filterBuilder.where(where);
    }

    let filter = filterBuilder.build();

    if (set) {
      filter = new SetFilterBuilder<GenericEntity>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);

    return this.entityRepository.updateAll(entity, filter.where, options);
  }

  @get('/entities/{id}', {
    operationId: 'findEntityById',
    responses: {
      '200': {
        description: 'Entity model instance',
        content: {
          'application/json': {
            schema: getModelSchemaRef(GenericEntity, {
              includeRelations: true,
              exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof GenericEntity)[],
            }),
          },
        },
      },
      '400': {
        description: 'Bad request - malformed filter or query parameter',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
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
              error: getJsonSchema(HttpErrorResponse),
            },
          },
        },
      },
    },
  })
  async findById(
    @param.path.string('id') id: string,
    @param.query.object('filter', getFilterSchemaFor(GenericEntity))
    filter?: FilterExcludingWhere<GenericEntity>,
  ): Promise<GenericEntity> {
    sanitizeFilterFields(filter);
    processIncludes<GenericEntity>(filter);
    processLookups<GenericEntity>(filter);

    return this.entityRepository.findById(id, filter);
  }

  @transactional()
  @patch('/entities/{id}', {
    operationId: 'updateEntityById',
    responses: {
      '204': {
        description: 'Entity PATCH success',
      },
      '404': {
        description: 'Entity not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async updateById(
    @param.path.string('id') id: string,
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(GenericEntity, {
            title: 'PartialEntity',
            partial: true,
            exclude: [...UPDATE_EXCLUDED_FIELDS, '_children'] as (keyof GenericEntity)[],
            includeRelations: false,
          }),
        },
      },
    })
    entity: Omit<GenericEntity, UpdateExcludedFields>,
    @inject('active.transaction.options', { optional: true })
    options: any = {},
  ): Promise<void> {
    await this.entityRepository.updateById(id, entity, options);
  }

  @transactional()
  @put('/entities/{id}', {
    operationId: 'replaceEntityById',
    responses: {
      '204': {
        description: 'Entity PUT success',
      },
      '404': {
        description: 'Entity not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async replaceById(
    @param.path.string('id') id: string,
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(GenericEntity, {
            title: 'ReplaceEntity',
            exclude: [...UPDATE_EXCLUDED_FIELDS, '_children'] as (keyof GenericEntity)[],
            includeRelations: false,
          }),
        },
      },
    })
    entity: Omit<GenericEntity, UpdateExcludedFields>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<void> {
    await this.entityRepository.replaceById(id, entity, options);
  }

  @transactional()
  @del('/entities/{id}', {
    operationId: 'deleteEntityById',
    responses: {
      '204': {
        description: 'Entity DELETE success',
      },
      '404': {
        description: 'Entity not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async deleteById(
    @param.path.string('id') id: string,
    @inject('active.transaction.options', { optional: true })
    options: any = {},
  ): Promise<void> {
    await this.entityRepository.deleteById(id, options);
  }

  @get('/entities/{id}/parents', {
    operationId: 'findParentsByEntityId',
    responses: {
      '200': {
        description: 'Array of parent Entity model instances',
        content: {
          'application/json': {
            schema: {
              type: 'array',
              items: getModelSchemaRef(GenericEntity, {
                includeRelations: true,
                exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof GenericEntity)[],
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async findParents(
    @param.path.string('id') id: string,
    @param.query.object('set') set?: Set,
    @param.query.object('filter', getFilterSchemaFor(GenericEntity))
    filter?: Filter<GenericEntity>,
  ): Promise<GenericEntity[]> {
    if (set) {
      filter = new SetFilterBuilder<GenericEntity>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);
    processIncludes<GenericEntity>(filter);
    processLookups<GenericEntity>(filter);

    return this.entityRepository.findParents(id, filter);
  }

  @get('/entities/{id}/children', {
    operationId: 'findChildrenByEntityId',
    responses: {
      '200': {
        description: 'Array of child Entity model instances',
        content: {
          'application/json': {
            schema: {
              type: 'array',
              items: getModelSchemaRef(GenericEntity, {
                includeRelations: true,
                exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof GenericEntity)[],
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  async findChildren(
    @param.path.string('id') id: string,
    @param.query.object('set') set?: Set,
    @param.query.object('filter', getFilterSchemaFor(GenericEntity))
    filter?: Filter<GenericEntity>,
  ): Promise<GenericEntity[]> {
    if (set) {
      filter = new SetFilterBuilder<GenericEntity>(set, {
        filter: filter,
      }).build();
    }

    sanitizeFilterFields(filter);
    processIncludes<GenericEntity>(filter);
    processLookups<GenericEntity>(filter);

    return this.entityRepository.findChildren(id, filter);
  }

  @post('/entities/{id}/children', {
    operationId: 'createChildEntity',
    responses: {
      '200': {
        description: 'Child Entity model instance',
        content: {
          'application/json': {
            schema: getModelSchemaRef(GenericEntity, {
              exclude: [...ALWAYS_HIDDEN_FIELDS, '_relationMetadata'] as (keyof GenericEntity)[],
            }),
          },
        },
      },
      '429': {
        description: 'Entity limit is exceeded',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
      '409': {
        description: 'Entity name already exists.',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
      '404': {
        description: 'Parent entity not found',
        content: {
          'application/json': {
            schema: {
              properties: {
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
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
                error: getJsonSchema(HttpErrorResponse),
              },
            },
          },
        },
      },
    },
  })
  @transactional()
  async createChild(
    @param.path.string('id') id: string,
    @requestBody({
      content: {
        'application/json': {
          schema: getModelSchemaRef(GenericEntity, {
            title: 'NewChildEntity',
            exclude: [
              ...STRICTLY_INTERNAL_FIELDS,
              '_parents',
              '_children',
            ] as (keyof GenericEntity)[],
            includeRelations: false,
          }),
        },
      },
    })
    entity: Omit<GenericEntity, StrictlyInternalFields | '_parents'>,
    @inject('active.transaction.options', { optional: true })
    options: Options = {},
  ): Promise<GenericEntity> {
    const idempotencyKey = this.req.headers['x-idempotency-key'];
    if (idempotencyKey) {
      options = { ...options, idempotencyKey: String(idempotencyKey) };
    }
    return this.entityRepository.createChild(id, entity, options);
  }
}
