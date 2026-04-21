import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Admin, Partitioners } from 'kafkajs';
import { KAFKA_TOPICS, KafkaTopic } from '../../common/constants/kafka-topics';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private kafka: Kafka;
  private producer: Producer;

  constructor(private readonly configService: ConfigService) {
    this.kafka = new Kafka({
      clientId: this.configService.get<string>('kafka.clientId'),
      brokers: this.configService.get<string[]>('kafka.brokers', ['localhost:9092']),
    });
    this.producer = this.kafka.producer({
      createPartitioner: Partitioners.LegacyPartitioner,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.producer.connect();
    await this.ensureTopicsExist();
  }

  async onModuleDestroy(): Promise<void> {
    await this.producer.disconnect();
  }

  async send(topic: KafkaTopic, message: Record<string, unknown>): Promise<void> {
    await this.producer.send({
      topic,
      messages: [{ value: JSON.stringify(message), timestamp: Date.now().toString() }],
    });
  }

  async sendWithKey(
    topic: KafkaTopic,
    key: string,
    message: Record<string, unknown>,
  ): Promise<void> {
    await this.producer.send({
      topic,
      messages: [{ key, value: JSON.stringify(message), timestamp: Date.now().toString() }],
    });
  }

  private async ensureTopicsExist(): Promise<void> {
    const admin: Admin = this.kafka.admin();
    await admin.connect();

    try {
      const existingTopics = await admin.listTopics();
      const topicsToCreate = Object.values(KAFKA_TOPICS)
        .filter((topic) => !existingTopics.includes(topic))
        .map((topic) => ({
          topic,
          numPartitions: this.getPartitionCount(topic),
          replicationFactor: 1,
        }));

      if (topicsToCreate.length > 0) {
        await admin.createTopics({ topics: topicsToCreate });
      }
    } finally {
      await admin.disconnect();
    }
  }

  private getPartitionCount(topic: string): number {
    const partitionMap: Record<string, number> = {
      [KAFKA_TOPICS.JOBS_COMMAND]: 1,
      [KAFKA_TOPICS.EXTRACT]: 6,
      [KAFKA_TOPICS.TRANSFORM]: 6,
      [KAFKA_TOPICS.VALIDATE]: 6,
      [KAFKA_TOPICS.LOAD]: 3,
      [KAFKA_TOPICS.PROGRESS]: 1,
      [KAFKA_TOPICS.ERRORS]: 3,
      [KAFKA_TOPICS.RECONCILIATION]: 1,
      [KAFKA_TOPICS.DLQ]: 1,
    };
    return partitionMap[topic] ?? 1;
  }
}
