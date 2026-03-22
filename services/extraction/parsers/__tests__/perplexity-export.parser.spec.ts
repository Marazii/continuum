import { Test, TestingModule } from '@nestjs/testing';
import { PerplexityExportParser } from '../perplexity-export.parser';

describe('PerplexityExportParser', () => {
  let parser: PerplexityExportParser;

  const validExport = {
    conversations: [
      {
        id: 'conv-1',
        title: 'Test Conversation',
        created_at: '2024-01-01T10:00:00.000Z',
        updated_at: '2024-01-01T10:30:00.000Z',
        messages: [
          {
            id: 'msg-1',
            role: 'user',
            content: 'What is machine learning?',
            created_at: '2024-01-01T10:00:00.000Z',
            sources: [],
          },
          {
            id: 'msg-2',
            role: 'assistant',
            content: 'Machine learning is a subset of artificial intelligence.',
            created_at: '2024-01-01T10:00:05.000Z',
            sources: [
              {
                title: 'Introduction to ML',
                url: 'https://wikipedia.org/wiki/Machine_learning',
                snippet: 'Machine learning is...',
              },
              {
                title: 'ML Guide',
                url: 'https://towardsdatascience.com/intro-to-ml',
                snippet: 'A guide to machine learning...',
              },
            ],
          },
        ],
      },
      {
        id: 'conv-2',
        title: 'Another Conversation',
        created_at: '2024-01-05T08:00:00.000Z',
        updated_at: '2024-01-05T08:15:00.000Z',
        messages: [
          {
            id: 'msg-3',
            role: 'user',
            content: 'Explain neural networks.',
            created_at: '2024-01-05T08:00:00.000Z',
          },
          {
            id: 'msg-4',
            role: 'assistant',
            content: 'Neural networks are computational models inspired by the brain.',
            created_at: '2024-01-05T08:00:10.000Z',
            sources: [
              {
                title: 'Neural Networks Explained',
                url: 'https://deeplearning.ai/neural-networks',
                snippet: 'Neural networks consist of layers...',
              },
            ],
          },
        ],
      },
    ],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PerplexityExportParser],
    }).compile();

    parser = module.get<PerplexityExportParser>(PerplexityExportParser);
  });

  describe('sourceModel', () => {
    it('should have sourceModel set to perplexity', () => {
      expect(parser.sourceModel).toBe('perplexity');
    });
  });

  describe('parse()', () => {
    describe('valid full export', () => {
      it('should return a valid RawConversationSignals object', async () => {
        const result = await parser.parse(validExport);

        expect(result).toBeDefined();
        expect(result.sourceModel).toBe('perplexity');
        expect(result.conversationTexts).toBeDefined();
        expect(Array.isArray(result.conversationTexts)).toBe(true);
        expect(result.rawMessages).toBeDefined();
        expect(Array.isArray(result.rawMessages)).toBe(true);
        expect(result.metadata).toBeDefined();
        expect(result.sourceReferences).toBeDefined();
        expect(Array.isArray(result.sourceReferences)).toBe(true);
      });

      it('should extract conversation texts for all conversations', async () => {
        const result = await parser.parse(validExport);

        expect(result.conversationTexts).toHaveLength(2);
        expect(result.conversationTexts[0]).toContain('What is machine learning?');
        expect(result.conversationTexts[0]).toContain('Machine learning is a subset of artificial intelligence.');
        expect(result.conversationTexts[1]).toContain('Explain neural networks.');
        expect(result.conversationTexts[1]).toContain('Neural networks are computational models inspired by the brain.');
      });

      it('should include all raw messages with correct fields', async () => {
        const result = await parser.parse(validExport);

        expect(result.rawMessages).toHaveLength(4);

        const firstMessage = result.rawMessages[0];
        expect(firstMessage.role).toBe('user');
        expect(firstMessage.content).toBe('What is machine learning?');
        expect(firstMessage.timestamp).toBe('2024-01-01T10:00:00.000Z');

        const secondMessage = result.rawMessages[1];
        expect(secondMessage.role).toBe('assistant');
        expect(secondMessage.content).toBe('Machine learning is a subset of artificial intelligence.');
      });

      it('should compute correct metadata.totalConversations', async () => {
        const result = await parser.parse(validExport);

        expect(result.metadata.totalConversations).toBe(2);
      });

      it('should compute correct metadata.totalMessages', async () => {
        const result = await parser.parse(validExport);

        expect(result.metadata.totalMessages).toBe(4);
      });

      it('should compute correct metadata.dateRange', async () => {
        const result = await parser.parse(validExport);

        expect(result.metadata.dateRange).toBeDefined();
        expect(result.metadata.dateRange.earliest).toBe('2024-01-01T10:00:00.000Z');
        expect(result.metadata.dateRange.latest).toBe('2024-01-05T08:15:00.000Z');
      });

      it('should extract source references from messages', async () => {
        const result = await parser.parse(validExport);

        expect(result.sourceReferences.length).toBeGreaterThan(0);
      });

      it('should extract unique source domains from messages', async () => {
        const result = await parser.parse(validExport);

        const domains = result.sourceReferences.map((ref) => ref.domain);
        expect(domains).toContain('wikipedia.org');
        expect(domains).toContain('towardsdatascience.com');
        expect(domains).toContain('deeplearning.ai');
      });

      it('should not duplicate domains that appear multiple times', async () => {
        const exportWithDuplicateDomains = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Conv 1',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'assistant',
                  content: 'Some answer',
                  created_at: '2024-01-01T10:00:05.000Z',
                  sources: [
                    {
                      title: 'Wiki Article 1',
                      url: 'https://wikipedia.org/wiki/Topic1',
                      snippet: 'Snippet 1',
                    },
                    {
                      title: 'Wiki Article 2',
                      url: 'https://wikipedia.org/wiki/Topic2',
                      snippet: 'Snippet 2',
                    },
                  ],
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportWithDuplicateDomains);

        const domains = result.sourceReferences.map((ref) => ref.domain);
        const wikipediaEntries = domains.filter((d) => d === 'wikipedia.org');
        expect(wikipediaEntries).toHaveLength(1);
      });
    });

    describe('empty conversations array', () => {
      it('should return signals with empty conversationTexts', async () => {
        const emptyExport = { conversations: [] };

        const result = await parser.parse(emptyExport);

        expect(result.conversationTexts).toHaveLength(0);
      });

      it('should return signals with empty rawMessages', async () => {
        const emptyExport = { conversations: [] };

        const result = await parser.parse(emptyExport);

        expect(result.rawMessages).toHaveLength(0);
      });

      it('should return signals with empty sourceReferences', async () => {
        const emptyExport = { conversations: [] };

        const result = await parser.parse(emptyExport);

        expect(result.sourceReferences).toHaveLength(0);
      });

      it('should return metadata with zero counts', async () => {
        const emptyExport = { conversations: [] };

        const result = await parser.parse(emptyExport);

        expect(result.metadata.totalConversations).toBe(0);
        expect(result.metadata.totalMessages).toBe(0);
      });

      it('should return metadata with null or undefined dateRange when no conversations', async () => {
        const emptyExport = { conversations: [] };

        const result = await parser.parse(emptyExport);

        const { dateRange } = result.metadata;
        const isNullOrUndefined = dateRange == null || (dateRange.earliest == null && dateRange.latest == null);
        expect(isNullOrUndefined).toBe(true);
      });

      it('should still have sourceModel set to perplexity', async () => {
        const emptyExport = { conversations: [] };

        const result = await parser.parse(emptyExport);

        expect(result.sourceModel).toBe('perplexity');
      });
    });

    describe('missing conversations key', () => {
      it('should throw InvalidExportFormatError when conversations key is missing', async () => {
        const invalidData = { data: [] };

        await expect(parser.parse(invalidData)).rejects.toThrow();
      });

      it('should throw an error with a descriptive message when conversations key is missing', async () => {
        const invalidData = { data: [] };

        await expect(parser.parse(invalidData)).rejects.toThrow(/invalid|format|conversations/i);
      });

      it('should throw when rawData is null', async () => {
        await expect(parser.parse(null)).rejects.toThrow();
      });

      it('should throw when rawData is undefined', async () => {
        await expect(parser.parse(undefined)).rejects.toThrow();
      });

      it('should throw when rawData is a string', async () => {
        await expect(parser.parse('not an object')).rejects.toThrow();
      });

      it('should throw when rawData is a number', async () => {
        await expect(parser.parse(42)).rejects.toThrow();
      });

      it('should throw when rawData is an array', async () => {
        await expect(parser.parse([])).rejects.toThrow();
      });

      it('should throw when conversations is not an array', async () => {
        const invalidData = { conversations: 'not-an-array' };

        await expect(parser.parse(invalidData)).rejects.toThrow();
      });

      it('should throw when conversations is null', async () => {
        const invalidData = { conversations: null };

        await expect(parser.parse(invalidData)).rejects.toThrow();
      });
    });

    describe('messages with no sources', () => {
      it('should return empty sourceReferences when no messages have sources', async () => {
        const exportWithNoSources = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'user',
                  content: 'Hello',
                  created_at: '2024-01-01T10:00:00.000Z',
                },
                {
                  id: 'msg-2',
                  role: 'assistant',
                  content: 'Hi there!',
                  created_at: '2024-01-01T10:00:05.000Z',
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportWithNoSources);

        expect(result.sourceReferences).toHaveLength(0);
      });

      it('should return empty sourceReferences when sources field is an empty array', async () => {
        const exportWithEmptySources = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'assistant',
                  content: 'Some response',
                  created_at: '2024-01-01T10:00:05.000Z',
                  sources: [],
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportWithEmptySources);

        expect(result.sourceReferences).toHaveLength(0);
      });

      it('should still extract conversation texts when no sources are present', async () => {
        const exportWithNoSources = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'user',
                  content: 'What is TypeScript?',
                  created_at: '2024-01-01T10:00:00.000Z',
                },
                {
                  id: 'msg-2',
                  role: 'assistant',
                  content: 'TypeScript is a typed superset of JavaScript.',
                  created_at: '2024-01-01T10:00:05.000Z',
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportWithNoSources);

        expect(result.conversationTexts).toHaveLength(1);
        expect(result.conversationTexts[0]).toContain('What is TypeScript?');
        expect(result.conversationTexts[0]).toContain('TypeScript is a typed superset of JavaScript.');
      });
    });

    describe('source domain extraction', () => {
      it('should correctly extract domain from a standard URL', async () => {
        const exportData = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'assistant',
                  content: 'Answer',
                  created_at: '2024-01-01T10:00:05.000Z',
                  sources: [
                    {
                      title: 'GitHub Docs',
                      url: 'https://github.com/docs/overview',
                      snippet: 'GitHub docs...',
                    },
                  ],
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportData);

        expect(result.sourceReferences.some((ref) => ref.domain === 'github.com')).toBe(true);
      });

      it('should handle URLs with subdomains correctly', async () => {
        const exportData = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'assistant',
                  content: 'Answer',
                  created_at: '2024-01-01T10:00:05.000Z',
                  sources: [
                    {
                      title: 'Blog Post',
                      url: 'https://blog.example.com/post/123',
                      snippet: 'Blog snippet...',
                    },
                  ],
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportData);

        const domains = result.sourceReferences.map((ref) => ref.domain);
        expect(domains.some((d) => d.includes('example.com'))).toBe(true);
      });

      it('should collect sources from multiple conversations', async () => {
        const multiConvExport = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Conv 1',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'assistant',
                  content: 'Answer 1',
                  created_at: '2024-01-01T10:00:05.000Z',
                  sources: [
                    {
                      title: 'Source A',
                      url: 'https://sourcea.com/article',
                      snippet: 'Snippet A',
                    },
                  ],
                },
              ],
            },
            {
              id: 'conv-2',
              title: 'Conv 2',
              created_at: '2024-01-02T10:00:00.000Z',
              updated_at: '2024-01-02T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-2',
                  role: 'assistant',
                  content: 'Answer 2',
                  created_at: '2024-01-02T10:00:05.000Z',
                  sources: [
                    {
                      title: 'Source B',
                      url: 'https://sourceb.com/article',
                      snippet: 'Snippet B',
                    },
                  ],
                },
              ],
            },
          ],
        };

        const result = await parser.parse(multiConvExport);

        const domains = result.sourceReferences.map((ref) => ref.domain);
        expect(domains).toContain('sourcea.com');
        expect(domains).toContain('sourceb.com');
      });

      it('should include source title and url in source references', async () => {
        const exportData = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'assistant',
                  content: 'Answer',
                  created_at: '2024-01-01T10:00:05.000Z',
                  sources: [
                    {
                      title: 'Specific Source Title',
                      url: 'https://specificsource.com/page',
                      snippet: 'A snippet',
                    },
                  ],
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportData);

        const ref = result.sourceReferences.find((r) => r.domain === 'specificsource.com');
        expect(ref).toBeDefined();
        expect(ref!.url).toBe('https://specificsource.com/page');
        expect(ref!.title).toBe('Specific Source Title');
      });
    });

    describe('metadata.dateRange computation', () => {
      it('should set earliest to the oldest conversation created_at', async () => {
        const result = await parser.parse(validExport);

        expect(result.metadata.dateRange.earliest).toBe('2024-01-01T10:00:00.000Z');
      });

      it('should set latest to the most recent conversation updated_at', async () => {
        const result = await parser.parse(validExport);

        expect(result.metadata.dateRange.latest).toBe('2024-01-05T08:15:00.000Z');
      });

      it('should handle single conversation date range', async () => {
        const singleConvExport = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Single Conv',
              created_at: '2024-03-15T12:00:00.000Z',
              updated_at: '2024-03-15T13:00:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'user',
                  content: 'Hello',
                  created_at: '2024-03-15T12:00:00.000Z',
                },
              ],
            },
          ],
        };

        const result = await parser.parse(singleConvExport);

        expect(result.metadata.dateRange.earliest).toBe('2024-03-15T12:00:00.000Z');
        expect(result.metadata.dateRange.latest).toBe('2024-03-15T13:00:00.000Z');
      });

      it('should correctly order dates when conversations are out of chronological order', async () => {
        const unorderedExport = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Newer Conv',
              created_at: '2024-06-01T10:00:00.000Z',
              updated_at: '2024-06-01T10:30:00.000Z',
              messages: [],
            },
            {
              id: 'conv-2',
              title: 'Older Conv',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [],
            },
          ],
        };

        const result = await parser.parse(unorderedExport);

        expect(result.metadata.dateRange.earliest).toBe('2024-01-01T10:00:00.000Z');
        expect(result.metadata.dateRange.latest).toBe('2024-06-01T10:30:00.000Z');
      });
    });

    describe('conversation text format', () => {
      it('should include role labels in conversation text', async () => {
        const singleConvExport = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'user',
                  content: 'Tell me about AI.',
                  created_at: '2024-01-01T10:00:00.000Z',
                },
                {
                  id: 'msg-2',
                  role: 'assistant',
                  content: 'AI stands for Artificial Intelligence.',
                  created_at: '2024-01-01T10:00:05.000Z',
                },
              ],
            },
          ],
        };

        const result = await parser.parse(singleConvExport);

        expect(result.conversationTexts[0]).toMatch(/user|User/);
        expect(result.conversationTexts[0]).toMatch(/assistant|Assistant/);
      });

      it('should preserve message content in conversation texts', async () => {
        const exportData = {
          conversations: [
            {
              id: 'conv-1',
              title: 'Test',
              created_at: '2024-01-01T10:00:00.000Z',
              updated_at: '2024-01-01T10:30:00.000Z',
              messages: [
                {
                  id: 'msg-1',
                  role: 'user',
                  content: 'Very specific question about quantum computing',
                  created_at: '2024-01-01T10:00:00.000Z',
                },
              ],
            },
          ],
        };

        const result = await parser.parse(exportData);

        expect(result.conversationTexts[0]).toContain('Very specific question about quantum computing');
      });
    });

    describe('rawMessages format', () => {
      it('should flatten messages from all conversations into rawMessages', async () => {
        const result = await parser.parse(validExport);

        expect(result.rawMessages).toHaveLength(4);
      });

      it('should preserve role in rawMessages', async () => {
        const result = await parser.parse(validExport);

        const userMessages = result.rawMessages.filter((m) => m.role === 'user');
        const assistantMessages = result.rawMessages.filter((m) => m.role === 'assistant');

        expect(userMessages).toHaveLength(2);
        expect(assistantMessages).toHaveLength(2);
      });

      it('should preserve content in rawMessages', async () => {
        const result = await parser.parse(validExport);

        const contents = result.rawMessages.map((m) => m.content);
        expect(contents).toContain('What is machine learning?');
        expect(contents).toContain('Machine learning is a subset of artificial intelligence.');
        expect(contents).toContain('Explain neural networks.');
        expect(contents).toContain('Neural networks are computational models inspired by the brain.');
      });

      it('should include timestamp in rawMessages', async () => {
        const result = await parser.parse(validExport);

        result.rawMessages.forEach((msg) => {
          expect(msg.timestamp).toBeDefined();
          expect(typeof msg.timestamp).toBe('string');
        });
      });
    });
  });
});