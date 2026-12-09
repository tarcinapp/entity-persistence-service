import type { Client } from '@loopback/testlab';
import { expect } from '@loopback/testlab';
import type { GenericEntity } from '../../../models';
import type { AppWithClient } from '../test-helper';
import { setupApplication, teardownApplication } from '../test-helper';

describe('POST /entities/{id}/children', () => {
  let client: Client;
  let appWithClient: AppWithClient | undefined;

  beforeEach(async () => {
    if (appWithClient) {
      await teardownApplication(appWithClient);
    }

    appWithClient = undefined;

    // Clear all environment variables
    Object.keys(process.env).forEach((key) => {
      delete process.env[key];
    });
  });

  afterEach(async () => {
    if (appWithClient) {
      await teardownApplication(appWithClient);
    }

    appWithClient = undefined;
  });

  after(async () => {
    if (appWithClient) {
      await teardownApplication(appWithClient);
    }

    appWithClient = undefined;
  });

  it('creates a child entity under a parent entity', async () => {
    appWithClient = await setupApplication({
      // use default values
    });
    ({ client } = appWithClient);

    // First create a parent entity
    const parentEntity: Partial<GenericEntity> = {
      _name: 'Parent Entity',
      _kind: 'entity',
      description: 'A parent entity',
    };

    const parentResponse = await client
      .post('/entities')
      .send(parentEntity)
      .expect(200);

    // Verify parent entity was created successfully
    expect(parentResponse.body._id).to.be.String();
    expect(parentResponse.body._name).to.be.equal('Parent Entity');

    // Create a child entity under the parent
    const childEntity: Partial<GenericEntity> = {
      _name: 'Child Entity',
      _kind: 'entity',
      description: 'A child entity',
    };

    const childResponse = await client
      .post(`/entities/${parentResponse.body._id}/children`)
      .send(childEntity)
      .expect(200);

    // Verify child entity was created successfully
    expect(childResponse.body._id).to.be.String();
    expect(childResponse.body._name).to.be.equal('Child Entity');
    expect(childResponse.body._parents).to.be.Array().lengthOf(1);
    expect(childResponse.body._parents[0]).to.be.equal(
      `tapp://localhost/entities/${parentResponse.body._id}`,
    );

    // Verify the relationship by getting the parent's children
    const childrenResponse = await client
      .get(`/entities/${parentResponse.body._id}/children`)
      .expect(200);

    expect(childrenResponse.body).to.be.Array().lengthOf(1);
    expect(childrenResponse.body[0]._id).to.be.equal(childResponse.body._id);

    // Verify that the parent's _children array was updated and _childrenCount is hidden
    const parentGetResponse = await client
      .get(`/entities/${parentResponse.body._id}`)
      .expect(200);

    expect(parentGetResponse.body._children).to.be.Array().lengthOf(1);
    expect(parentGetResponse.body._children[0]).to.equal(
      `tapp://localhost/entities/${childResponse.body._id}`,
    );
    // _childrenCount is an ALWAYS_HIDDEN field — must not appear in responses
    expect(parentGetResponse.body._childrenCount).to.be.undefined();
  });

  describe('idempotency', () => {
    it('returns the same child entity on retry with the same X-Idempotency-Key', async () => {
      appWithClient = await setupApplication({});
      ({ client } = appWithClient);

      // Create parent entity
      const parentResponse = await client
        .post('/entities')
        .send({ _name: 'Parent', _kind: 'entity' })
        .expect(200);
      const parentId = parentResponse.body._id;

      const payload = { _name: 'Child Entity', _kind: 'entity' };
      const key = 'idem-child-entity-key-001';

      const first = await client
        .post(`/entities/${parentId}/children`)
        .set('X-Idempotency-Key', key)
        .send(payload)
        .expect(200);

      const retry = await client
        .post(`/entities/${parentId}/children`)
        .set('X-Idempotency-Key', key)
        .send(payload)
        .expect(200);

      expect(retry.body._id).to.equal(first.body._id);
    });
  });
});
