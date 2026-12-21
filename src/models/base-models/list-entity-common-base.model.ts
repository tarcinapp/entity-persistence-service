import { model, property } from '@loopback/repository';
import { AccessControlBase } from './access-control-base.model';
import { RelationMetadataType } from '../base-types/relation-metadata-under-entity.type';

/**
 * Characters that are never accepted in `_name` (denylist, so every script and
 * emoji stays allowed). These are written as regex escapes (not literal
 * characters) because the string is used as a JSON Schema `pattern`:
 * - `<` `>`: HTML / script injection
 * - U+0000-001F, U+007F-009F: control characters (incl. tab, newline, NEL)
 * - U+2028, U+2029: line / paragraph separators
 * - U+200B, U+2060-2064, U+FEFF: invisible characters
 * - U+200E, U+200F, U+202A-202E, U+2066-2069: bidi marks / overrides (display spoofing)
 * U+200C / U+200D (ZWNJ / ZWJ) stay allowed: emoji sequences and Persian need them.
 */
const NAME_FORBIDDEN_CHARS =
  '<>\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029\\u200B\\u200E\\u200F' +
  '\\u202A-\\u202E\\u2060-\\u2064\\u2066-\\u2069\\uFEFF';

/**
 * JSON Schema `pattern` for `_name`: no forbidden characters and no leading
 * space. The `(?![\s\S])` end anchor is used instead of `$` because `$` in Java
 * (EPG) also matches before a trailing newline, whereas this behaves the same in
 * every regex engine.
 */
export const NAME_PATTERN = `^[^ ${NAME_FORBIDDEN_CHARS}][^${NAME_FORBIDDEN_CHARS}]*(?![\\s\\S])`;

/**
 * Inherits:
 * _id, _kind, _validFromDateTime, _validUntilDateTime, _version, _createdDateTime,
 * _createdBy, _lastUpdatedDateTime, _lastUpdatedBy, _idempotencyKey,
 * _ownerUsers, _ownerGroups, _viewerUsers, _viewerGroups
 *
 *  Adds:
 * _name, _slug, _ownerUsersCount, _ownerGroupsCount, _viewerUsersCount, _viewerGroupsCount,
 * _parentsCount, _childrenCount
 */
@model({
  settings: {
    strict: false,
  },
})
export class ListEntityCommonBase extends AccessControlBase {
  @property({
    type: 'string',
    required: false,
    jsonSchema: {
      minLength: 2,
      pattern: NAME_PATTERN,
    },
  })
  _name: string;

  @property({
    type: 'string',
    required: false,
  })
  _slug: string;

  @property({
    type: 'number',
    default: 0,
    hidden: true,
  })
  _ownerUsersCount?: number;

  @property({
    type: 'number',
    default: 0,
    hidden: true,
  })
  _ownerGroupsCount?: number;

  @property({
    type: 'number',
    default: 0,
    hidden: true,
  })
  _viewerUsersCount?: number;

  @property({
    type: 'number',
    default: 0,
    hidden: true,
  })
  _viewerGroupsCount?: number;

  @property({
    type: 'number',
    default: 0,
    hidden: true,
  })
  _parentsCount?: number;

  @property({
    type: 'number',
    default: 0,
    hidden: true,
  })
  _childrenCount?: number;

  /**
   * Parent references as URIs. Each concrete model defines this with @property
   * and model-specific regex validation. This type-only definition ensures
   * TypeScript type safety in base repositories.
   */
  _parents?: string[];

  /**
   * Child references as URIs. Each concrete model defines this with @property
   * and model-specific regex validation. This type-only definition ensures
   * TypeScript type safety in base repositories. Server-managed — never set by clients.
   */
  _children?: string[];

  @property({
    type: 'object',
    description:
      'Populated only on through-query endpoints (e.g. GET /lists/{id}/entities or GET /entities/{id}/lists). ' +
      'Contains the join-table metadata (_id, _kind, _validFromDateTime, _validUntilDateTime) ' +
      'from the ListToEntityRelation record that links the returned document to the queried parent. ' +
      'Always empty ({}) on direct list or entity endpoints.',
  })
  _relationMetadata?: RelationMetadataType;

  constructor(data?: Partial<ListEntityCommonBase>) {
    super(data);
  }
}
