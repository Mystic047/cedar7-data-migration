import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, WebSocket } from 'ws';
import { ProgressEvent, ErrorEvent } from '../../common/types';

type SubscribePayload = { jobId: string };

@WebSocketGateway({ path: '/ws/migration' })
export class MigrationGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private subscriptions = new Map<WebSocket, Set<string>>();

  handleConnection(client: WebSocket): void {
    this.subscriptions.set(client, new Set());
  }

  handleDisconnect(client: WebSocket): void {
    this.subscriptions.delete(client);
  }

  @SubscribeMessage('subscribe')
  handleSubscribe(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: SubscribePayload,
  ): void {
    const subs = this.subscriptions.get(client);
    if (subs && data.jobId) {
      subs.add(data.jobId);
    }
  }

  @SubscribeMessage('unsubscribe')
  handleUnsubscribe(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: SubscribePayload,
  ): void {
    const subs = this.subscriptions.get(client);
    if (subs && data.jobId) {
      subs.delete(data.jobId);
    }
  }

  emitProgress(event: ProgressEvent): void {
    this.broadcastToJob(event.jobId, 'job:progress', event);
  }

  emitError(event: ErrorEvent): void {
    this.broadcastToJob(event.jobId, 'job:error', event);
  }

  emitJobStatus(jobId: string, status: string): void {
    this.broadcastToJob(jobId, 'job:status', { jobId, status });
  }

  private broadcastToJob(jobId: string, event: string, data: unknown): void {
    for (const [client, subs] of this.subscriptions.entries()) {
      if (subs.has(jobId) && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ event, data }));
      }
    }
  }
}
