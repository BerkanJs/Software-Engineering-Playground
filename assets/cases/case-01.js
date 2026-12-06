/* Case 01: Input Validation & Bounds
 *
 * Texts are { en, tr }. Code comments are "English ||| Türkçe" and the page shows one side.
 * NestJS / .NET results were recorded against real /broken and /fixed endpoints; rows marked
 * `derived` were not sent. React rows are the outcomes that follow from the code shown.
 */
(function () {
  'use strict';

  const T = (en, tr) => ({ en, tr });
  const good = (text, metric, derived) => ({ tone: 'good', text, metric, derived });
  const bad = (text, metric, derived) => ({ tone: 'bad', text, metric, derived });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '01',
    title: T('Input Validation & Bounds', 'Girdi Doğrulama & Sınırlar'),
    recordedOn: 'Node 24.18 · .NET 10.0.403 · Windows 11 · 27 Nov 2026',
    summary: T(
      'Everything that crosses a <em>trust boundary</em> is hostile until proven otherwise: request bodies, query strings, third-party responses and, on the frontend, your own backend\'s responses.',
      '<em>Güven sınırını</em> geçen her şey, aksi kanıtlanana kadar düşmancadır: request body, query string, 3. parti cevaplar ve frontend\'de kendi backend\'inin cevapları.',
    ),
    rule: T(
      'Parse once at the boundary into a trusted type. Allowlist, don\'t blocklist. Every input has an upper bound, enforced <em>before</em> the work is done.',
      'Sınırda bir kez parse et, güvenilir bir tipe çevir. Yasaklıları değil, izin verilenleri listele. Her girdinin bir üst sınırı olsun ve bu sınır iş yapılmadan <em>önce</em> uygulansın.',
    ),

    topics: [
      // ================================================================================== 1
      {
        id: 'parse',
        title: T('Parse, don\'t validate', 'Parse et, sadece doğrulama'),
        problem: T(
          'A type annotation is a promise, not a check. TypeScript types are erased at runtime, and a cast (<code>as</code>) tells the compiler to stop asking. Unless something checks the data at runtime, the type says <code>string</code> while the value is <code>123</code>.',
          'Tip tanımı bir söz, kontrol değil. TypeScript tipleri runtime\'da silinir; <code>as</code> ise derleyiciye "sorma" der. Runtime\'da biri kontrol etmedikçe tip <code>string</code> derken değer <code>123</code> olabilir.',
        ),
        stacks: {
          nest: {
            file: 'broken.controller.ts / fixed/dto.ts',
            lang: 'typescript',
            broken: `
// Looks like a contract. Without a ValidationPipe it is erased ||| Sözleşme gibi görünüyor. ValidationPipe yoksa derlemede
// at compile time: \`dto\` is whatever JSON the client sent. ||| silinir: \`dto\`, client ne JSON gönderdiyse odur.
class CreatePostDto {
  title: string;
  body: string;
  publishState: 'draft' | 'published' | 'scheduled';
  tags: string[];
}

@Controller('broken')
export class BrokenController {
  @Post('posts')
  create(@Body() dto: CreatePostDto) {
    return this.store.add(dto);
  }
}`,
            fixed: `
export class CreatePostDto {
  @IsString() @Length(1, LIMITS.titleMaxLength)
  title: string;

  @IsString() @MaxLength(LIMITS.bodyMaxLength)
  body: string;

  @IsIn(PUBLISH_STATES)
  publishState: PublishState;

  @IsArray() @ArrayMaxSize(LIMITS.tagsMax)
  @IsString({ each: true })
  @Length(1, LIMITS.tagMaxLength, { each: true })
  tags: string[];
}

// After the pipe, \`dto\` really is a checked CreatePostDto. ||| Pipe'tan sonra \`dto\` gerçekten kontrol edilmiş bir CreatePostDto.
@Controller('fixed')
@UsePipes(new ValidationPipe({
  whitelist: true, forbidNonWhitelisted: true, transform: true,
}))
export class FixedController {
  @Post('posts')
  create(@Body() dto: CreatePostDto) { /* ... */ }
}`,
            recorded: [
              { title: T('Valid post', 'Geçerli post'), broken: good('201 Created', undefined, true), fixed: good('201 Created', undefined, true) },
              {
                title: T('Wrong types: <code>title: 123, body: null, tags: "x"</code>', 'Yanlış tipler: <code>title: 123, body: null, tags: "x"</code>'),
                broken: bad(T('201 Created. Stored <code>title: 123</code> and <code>body: null</code>', '201 Created. <code>title: 123</code> ve <code>body: null</code> kaydedildi'), undefined, true),
                fixed: good('400 Bad Request: <code>title must be a string</code>, …', undefined, true),
              },
              {
                title: T('Tag of 48 characters (limit 30)', '48 karakterlik tag (sınır 30)'),
                broken: bad(T('201 Created, stored as-is', '201 Created, olduğu gibi kaydedildi'), undefined, true),
                fixed: good('400 Bad Request', undefined, true),
              },
            ],
          },

          dotnet: {
            file: 'Broken/BrokenEndpoints.cs / Fixed/Contracts.cs',
            lang: 'csharp',
            broken: `
// Binds straight onto the entity. System.Text.Json still refuses ||| Doğrudan entity'ye bind ediyor. System.Text.Json string beklenen
// a number where a string is expected, but nothing checks ||| yere sayı gelirse yine reddeder, ama zorunlu alanları, uzunlukları,
// required fields, lengths, ranges or business rules. ||| aralıkları ve iş kurallarını kontrol eden hiçbir şey yok.
group.MapPost("/posts", (Post post, PostStore store) =>
{
    post.AuthorId ??= "current-user";
    return Results.Ok(store.Add(post));
});`,
            fixed: `
// .NET 10: DataAnnotations are enforced on minimal API ||| .NET 10: minimal API parametrelerinde DataAnnotations
// parameters; failures return 400 ValidationProblem. ||| otomatik uygulanır; hata olursa 400 ValidationProblem döner.
builder.Services.AddValidation();

public class CreatePostRequest : IValidatableObject
{
    [Required, StringLength(Limits.TitleMaxLength, MinimumLength = 1)]
    public string Title { get; init; } = default!;

    [Required, StringLength(Limits.BodyMaxLength)]
    public string Body { get; init; } = default!;

    [Required, MaxLength(Limits.TagsMax)]
    public List<string> Tags { get; init; } = default!;

    public IEnumerable<ValidationResult> Validate(ValidationContext _)
    {
        if (Tags.Any(t => string.IsNullOrWhiteSpace(t)
                          || t.Length > Limits.TagMaxLength))
            yield return new($"Each tag must be 1-{Limits.TagMaxLength} characters.",
                             [nameof(Tags)]);
    }
}

group.MapPost("/posts", (CreatePostRequest request, PostStore store) => /* ... */);`,
            recorded: [
              { title: T('Valid post', 'Geçerli post'), broken: good('200 OK'), fixed: good('200 OK') },
              {
                title: T('Wrong types: <code>title: 123, body: null, tags: "x"</code>', 'Yanlış tipler: <code>title: 123, body: null, tags: "x"</code>'),
                broken: good(T('400 Bad Request: the JSON deserializer refuses <code>123</code> for a <code>string</code>', '400 Bad Request: JSON deserializer <code>string</code> için <code>123</code>\'ü reddediyor')),
                fixed: good('400 Bad Request'),
              },
              {
                title: T('Tag of 48 characters (limit 30)', '48 karakterlik tag (sınır 30)'),
                broken: bad(T('200 OK, stored as-is', '200 OK, olduğu gibi kaydedildi')),
                fixed: good('400: <code>Each tag must be 1-30 characters.</code>'),
              },
            ],
          },

          react: {
            file: 'lib/posts-client.ts',
            lang: 'tsx',
            broken: `
// \`as\` checks nothing at runtime. The type says PostList, ||| \`as\` runtime'da hiçbir şeyi kontrol etmez. Tip PostList der,
// the value is whatever the server sent. ||| değer ise sunucu ne gönderdiyse odur.
export async function loadPosts(res: Response): Promise<PostList> {
  return (await res.json()) as PostList;
}

function PostCard({ post }: { post: Post }) {
  return (
    <div className="card">
      <h3>{post.title}</h3>
      <span>{new Date(post.publishedAt).toLocaleDateString()}</span>
      <span>{post.author.name}</span>
    </div>
  );
}`,
            fixed: `
const postSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(LIMITS.titleMaxLength),
  publishState: z.enum(['draft', 'published', 'scheduled']),
  publishedAt: z.iso.datetime(),
  author: z.object({ name: z.string().min(1) }),
  tags: z.array(z.string()).max(LIMITS.tagsMax),
});
const postListSchema = z.object({
  items: z.array(postSchema).max(LIMITS.pageSizeMax),
});

// Either a real PostList or an explicit error the UI must handle. ||| Ya gerçek bir PostList ya da UI'ın ele alması gereken açık bir hata.
export async function loadPosts(res: Response): Promise<LoadResult> {
  const parsed = postListSchema.safeParse(await res.json());
  if (!parsed.success) return { ok: false, error: parsed.error };
  return { ok: true, data: parsed.data };
}`,
            derived: [
              { title: T('Healthy response', 'Sağlıklı cevap'), broken: good(T('Renders the card: badge <code>Published</code>, date <code>27/11/2026</code>, author <code>Ada</code>', 'Kart çizildi: badge <code>Published</code>, tarih <code>27/11/2026</code>, yazar <code>Ada</code>')), fixed: good(T('Renders the card', 'Kart çizildi')) },
              { title: T('Deleted user: <code>author: null</code>', 'Silinmiş kullanıcı: <code>author: null</code>'), broken: crash(T("Render throws, the page goes blank: <code>TypeError: Cannot read properties of null (reading 'name')</code>", "Render patlıyor, sayfa beyaz kalıyor: <code>TypeError: Cannot read properties of null (reading 'name')</code>")), fixed: good(T('Handled error state: <code>items.0.author: Invalid input: expected object, received null</code>', 'Kontrollü hata ekranı: <code>items.0.author: Invalid input: expected object, received null</code>')) },
              { title: T('Field renamed: <code>publishedAt</code> → <code>published_at</code>', 'Alan adı değişti: <code>publishedAt</code> → <code>published_at</code>'), broken: bad(T('Card shows date <code>Invalid Date</code> (silently wrong)', 'Kartta tarih <code>Invalid Date</code> görünüyor (sessizce yanlış)')), fixed: good(T('Handled error state: <code>items.0.publishedAt: Invalid input: expected string, received undefined</code>', 'Kontrollü hata ekranı: <code>items.0.publishedAt: Invalid input: expected string, received undefined</code>')) },
            ],
          },
        },
        takeaways: [
          { title: 'NestJS', text: T('A DTO class does nothing on its own. The <code>ValidationPipe</code> (or a zod pipe) turns it into a runtime check. Without it, decorators and types are documentation.', 'DTO sınıfı tek başına hiçbir şey yapmaz. Onu runtime kontrolüne çeviren <code>ValidationPipe</code>\'tır (veya bir zod pipe). O olmadan decorator\'lar ve tipler sadece dokümantasyondur.') },
          { title: '.NET', text: T('Type-safe by default at the JSON level: <code>123</code> never becomes a <code>string</code>. But "is a string" is not "is a valid title": lengths and rules still need <code>AddValidation()</code> or FluentValidation.', 'JSON seviyesinde varsayılan olarak tip güvenli: <code>123</code> asla <code>string</code> olmaz. Ama "string olmak" "geçerli başlık olmak" değildir: uzunluk ve kurallar için yine <code>AddValidation()</code> veya FluentValidation gerekir.') },
          { title: 'React', text: T('The backend response is untrusted input too. A cast turns a contract change into a crash or a silently wrong screen; parsing turns it into one error, at the boundary, with the exact path.', 'Backend cevabı da güvenilmez girdidir. Cast, sözleşme değişikliğini bir çökmeye ya da sessizce yanlış bir ekrana çevirir; parse ise sınırda, tam yolu belli tek bir hataya.') },
        ],
      },

      // ================================================================================== 2
      {
        id: 'allowlist',
        title: T('Allowlists & mass assignment', 'Allowlist & mass assignment'),
        problem: T(
          'Define what is <em>allowed</em>, not what is forbidden: a blocklist is always missing something. The classic hole is binding the request onto the entity: the client sends <code>authorId</code> or <code>isFeatured</code> and the server stores it.',
          'Yasak olanı değil, <em>izin verileni</em> tanımla: yasaklı listesi hep eksik kalır. Klasik açık, request\'i doğrudan entity\'ye bağlamaktır: client <code>authorId</code> ya da <code>isFeatured</code> gönderir, sunucu da kaydeder.',
        ),
        stacks: {
          nest: {
            file: 'broken/broken.controller.ts / fixed/fixed.controller.ts',
            lang: 'typescript',
            broken: `
@Post('posts')
create(@Body() dto: CreatePostDto) {
  // Defaults first, then the client's body on top: ||| Önce varsayılanlar, üstüne client'ın body'si:
  // any field the client sends wins, including authorId. ||| client hangi alanı gönderirse o kazanır, authorId dahil.
  return this.store.add({
    authorId: 'current-user',
    isFeatured: false,
    ...dto,
  });
}`,
            fixed: `
// forbidNonWhitelisted: unknown fields are a 400, not silently kept. ||| forbidNonWhitelisted: bilinmeyen alanlar sessizce tutulmaz, 400 döner.
@UsePipes(new ValidationPipe({
  whitelist: true, forbidNonWhitelisted: true, transform: true,
}))
export class FixedController {
  @Post('posts')
  create(@Body() dto: CreatePostDto) {
    // Map field by field. Server-controlled values come ||| Alan alan eşle. Sunucunun kontrol ettiği değerler
    // from the auth context, never from the body. ||| body'den değil, auth context'ten gelir.
    return this.store.add({
      title: dto.title,
      body: dto.body,
      publishState: dto.publishState, // @IsIn(PUBLISH_STATES)
      tags: dto.tags,
      authorId: user.id,
      isFeatured: false,
    });
  }
}`,
            recorded: [
              {
                title: T('Outside the allowlist: <code>publishState: "archived"</code>', 'Allowlist dışında: <code>publishState: "archived"</code>'),
                broken: bad(T('201 Created. Stored <code>publishState: "archived"</code>', '201 Created. <code>publishState: "archived"</code> kaydedildi')),
                fixed: good('400: <code>publishState must be one of the following values: draft, published, scheduled</code>'),
              },
              {
                title: T('Undefined enum number: <code>publishState: 99</code>', 'Tanımsız enum sayısı: <code>publishState: 99</code>'),
                broken: bad(T('201 Created. Stored <code>publishState: 99</code>', '201 Created. <code>publishState: 99</code> kaydedildi'), undefined, true),
                fixed: good('400 Bad Request', undefined, true),
              },
              {
                title: T('Mass assignment: <code>authorId: "admin", isFeatured: true</code>', 'Mass assignment: <code>authorId: "admin", isFeatured: true</code>'),
                broken: bad(T('201 Created. Stored <code>authorId: "admin"</code>, <code>isFeatured: true</code>', '201 Created. <code>authorId: "admin"</code>, <code>isFeatured: true</code> kaydedildi')),
                fixed: good('400: <code>property authorId should not exist</code>, <code>property isFeatured should not exist</code>'),
              },
            ],
          },

          dotnet: {
            file: 'Broken/BrokenEndpoints.cs / Fixed/Contracts.cs',
            lang: 'csharp',
            broken: `
// A very common setup: enums as strings... ||| Çok yaygın bir ayar: enum'lar string olarak...
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
//  ...whose allowIntegerValues defaults to true: 99 binds fine. ||| ...ama allowIntegerValues varsayılan olarak true: 99 sorunsuz bind olur.

// Binding onto the entity exposes every settable property. ||| Entity'ye bind etmek, set edilebilen her property'yi açığa çıkarır.
group.MapPost("/posts", (Post post, PostStore store) =>
{
    post.AuthorId ??= "current-user"; // client value wins ||| client'ın değeri kazanır
    return Results.Ok(store.Add(post));
});`,
            fixed: `
// A request contract separate from the entity: AuthorId and ||| Entity'den ayrı bir request sözleşmesi: AuthorId ve
// IsFeatured cannot be bound because they don't exist here. ||| IsFeatured burada olmadığı için bind edilemez.
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public class CreatePostRequest
{
    [Required, JsonConverter(typeof(StrictEnumConverter<PublishState>))]
    public PublishState? PublishState { get; init; }
    // ...
}

// "draft" is accepted; 99 and "archived" are not. ||| "draft" kabul edilir; 99 ve "archived" edilmez.
public sealed class StrictEnumConverter<TEnum>()
    : JsonStringEnumConverter<TEnum>(JsonNamingPolicy.CamelCase,
                                     allowIntegerValues: false)
    where TEnum : struct, Enum;

group.MapPost("/posts", (CreatePostRequest request, PostStore store) =>
    Results.Ok(store.Add(new Post
    {
        Title = request.Title,
        PublishState = request.PublishState!.Value,
        AuthorId = user.Id,   // from the auth context ||| auth context'ten
        IsFeatured = false,
        // ...
    })));`,
            recorded: [
              {
                title: T('Outside the allowlist: <code>publishState: "archived"</code>', 'Allowlist dışında: <code>publishState: "archived"</code>'),
                broken: good(T('400 Bad Request: not a declared enum name', '400 Bad Request: tanımlı bir enum adı değil')),
                fixed: good('400 Bad Request'),
              },
              {
                title: T('Undefined enum number: <code>publishState: 99</code>', 'Tanımsız enum sayısı: <code>publishState: 99</code>'),
                broken: bad(T('200 OK. Stored <code>publishState: 99</code>, a value the enum doesn\'t define', '200 OK. Enum\'da olmayan <code>publishState: 99</code> değeri kaydedildi')),
                fixed: good(T('400 Bad Request: integers are not accepted', '400 Bad Request: sayı kabul edilmiyor')),
              },
              {
                title: T('Mass assignment: <code>authorId: "admin", isFeatured: true</code>', 'Mass assignment: <code>authorId: "admin", isFeatured: true</code>'),
                broken: bad(T('200 OK. Stored <code>authorId: "admin"</code>, <code>isFeatured: true</code>', '200 OK. <code>authorId: "admin"</code>, <code>isFeatured: true</code> kaydedildi')),
                fixed: good(T('400 Bad Request: unmapped JSON member', '400 Bad Request: eşlenmemiş JSON alanı')),
              },
            ],
          },

          react: {
            file: 'lib/view-model.ts',
            lang: 'tsx',
            broken: `
const STATE_LABEL: Record<PublishState, string> = {
  draft: 'Draft',
  published: 'Published',
  scheduled: 'Scheduled',
};

// The backend ships a new state ("archived") before the frontend ||| Backend, frontend henüz bilmeden yeni bir durum ("archived")
// knows about it. The lookup returns undefined; React renders ||| yayınlıyor. Lookup undefined döner; React hiçbir şey
// nothing; nobody gets an error. The badge is just... empty. ||| çizmez; kimse hata almaz. Badge sadece... boş.
function StateBadge({ post }: { post: Post }) {
  return <span className="badge">{STATE_LABEL[post.publishState]}</span>;
}`,
            fixed: `
// The allowlist lives in the schema. A value outside it fails ||| Allowlist şemanın içinde. Dışındaki bir değer yanlış bir
// at the boundary with a precise message instead of rendering ||| UI çizmek yerine sınırda, net bir mesajla
// a wrong UI. ||| hata verir.
const PUBLISH_STATES = ['draft', 'published', 'scheduled'] as const;

const postSchema = z.object({
  // ...
  publishState: z.enum(PUBLISH_STATES),
});

// Exhaustive by construction: adding a state to PUBLISH_STATES ||| Yapısı gereği eksiksiz: PUBLISH_STATES'e yeni durum eklemek,
// is a compile error here until it gets a label. ||| buna bir etiket verilene kadar derleme hatasıdır.
const STATE_LABEL: Record<(typeof PUBLISH_STATES)[number], string> = {
  draft: 'Draft',
  published: 'Published',
  scheduled: 'Scheduled',
};`,
            derived: [
              { title: T('Healthy response', 'Sağlıklı cevap'), broken: good(T('Renders the card: badge <code>Published</code>, date <code>27/11/2026</code>, author <code>Ada</code>', 'Kart çizildi: badge <code>Published</code>, tarih <code>27/11/2026</code>, yazar <code>Ada</code>')), fixed: good(T('Renders the card', 'Kart çizildi')) },
              { title: T('New enum value: <code>publishState: "archived"</code>', 'Yeni enum değeri: <code>publishState: "archived"</code>'), broken: bad(T('Badge renders empty, no error anywhere (silently wrong)', 'Badge boş çiziliyor, hiçbir yerde hata yok (sessizce yanlış)')), fixed: good(T('Handled error state: <code>items.0.publishState: Invalid option: expected one of "draft"|"published"|"scheduled"</code>', 'Kontrollü hata ekranı: <code>items.0.publishState: Invalid option: expected one of "draft"|"published"|"scheduled"</code>')) },
              { title: T('Enum as a number: <code>publishState: 1</code>', 'Sayı olarak enum: <code>publishState: 1</code>'), broken: bad(T('Badge renders empty (silently wrong)', 'Badge boş çiziliyor (sessizce yanlış)')), fixed: good(T('Handled error state: <code>items.0.publishState: Invalid option: expected one of "draft"|"published"|"scheduled"</code>', 'Kontrollü hata ekranı: <code>items.0.publishState: Invalid option: expected one of "draft"|"published"|"scheduled"</code>')) },
            ],
          },
        },
        takeaways: [
          { title: 'Mass assignment', text: T('Never bind a request onto an entity, and never spread a body into one. Use a request contract with only client-settable fields, then map explicitly.', 'Request\'i asla doğrudan entity\'ye bağlama, body\'yi entity\'ye spread etme. Sadece client\'ın set edebileceği alanları içeren bir request sözleşmesi kullan, sonra açıkça eşle.') },
          { title: T('.NET gotcha', '.NET tuzağı'), text: T('<code>JsonStringEnumConverter</code> still accepts integers, and <code>(PublishState)99</code> is a valid C# value. Disable integers or check <code>Enum.IsDefined</code>.', '<code>JsonStringEnumConverter</code> sayıları da kabul eder ve <code>(PublishState)99</code> geçerli bir C# değeridir. Sayıları kapat ya da <code>Enum.IsDefined</code> ile kontrol et.') },
          { title: T('Unknown fields', 'Bilinmeyen alanlar'), text: T('Nest\'s <code>forbidNonWhitelisted</code> and .NET\'s <code>JsonUnmappedMemberHandling.Disallow</code> turn "silently ignored" into an explicit 400, so client bugs surface immediately.', 'Nest\'te <code>forbidNonWhitelisted</code>, .NET\'te <code>JsonUnmappedMemberHandling.Disallow</code> "sessizce yok sayıldı"yı açık bir 400\'e çevirir; client hataları hemen ortaya çıkar.') },
        ],
      },

      // ================================================================================== 3
      {
        id: 'page-size',
        title: T('Bounded page size', 'Sınırlı sayfa boyutu'),
        problem: T(
          'Every list endpoint needs an upper bound. <code>?limit=1000000</code> on an unbounded endpoint serializes the whole table: one request, one big allocation, and a trivially repeatable way to slow the service down.',
          'Her liste endpoint\'inin bir üst sınırı olmalı. Sınırsız bir endpoint\'te <code>?limit=1000000</code> bütün tabloyu serialize eder: tek istek, tek büyük bellek ayırma ve servisi yavaşlatmanın kolayca tekrarlanabilir bir yolu.',
        ),
        stacks: {
          nest: {
            file: 'broken/broken.controller.ts / fixed/dto.ts',
            lang: 'typescript',
            broken: `
// \`limit\` is trusted as-is. ||| \`limit\` olduğu gibi güveniliyor.
@Get('posts')
list(@Query('limit') limit = '20', @Query('offset') offset = '0') {
  const items = this.store.page(Number(offset), Number(limit));
  return { total: this.store.total, count: items.length, items };
}`,
            fixed: `
export class ListPostsQuery {
  @IsOptional() @Type(() => Number)
  @IsInt() @Min(1) @Max(LIMITS.pageSizeMax) // 100
  limit: number = 20;

  @IsOptional() @Type(() => Number)
  @IsInt() @Min(0)
  offset: number = 0;
}

@Get('posts')
list(@Query() query: ListPostsQuery) {
  const items = this.store.page(query.offset, query.limit);
  return { total: this.store.total, count: items.length, items };
}`,
            recorded: [{
              title: T('<code>GET /posts?limit=1000000</code> (table has 50,000 rows)', '<code>GET /posts?limit=1000000</code> (tabloda 50.000 satır var)'),
              broken: bad(T('200 OK: all 50,000 posts', '200 OK: 50.000 postun hepsi'), '18.5 MB · 83 ms'),
              fixed: good('400: <code>limit must not be greater than 100</code>', '89 B · 27 ms'),
            }],
          },

          dotnet: {
            file: 'Broken/BrokenEndpoints.cs / Fixed/Contracts.cs',
            lang: 'csharp',
            broken: `
// \`limit\` is trusted as-is. ||| \`limit\` olduğu gibi güveniliyor.
group.MapGet("/posts", (PostStore store, int limit = 20, int offset = 0) =>
{
    var items = store.Page(offset, limit);
    return Results.Ok(new { total = store.Total, count = items.Count, items });
});`,
            fixed: `
public class ListPostsQuery
{
    [Range(1, Limits.PageSizeMax)]   // 100
    public int Limit { get; init; } = 20;

    [Range(0, int.MaxValue)]
    public int Offset { get; init; } = 0;
}

group.MapGet("/posts", ([AsParameters] ListPostsQuery query, PostStore store) =>
{
    var items = store.Page(query.Offset, query.Limit);
    return Results.Ok(new { total = store.Total, count = items.Count, items });
});`,
            recorded: [{
              title: T('<code>GET /posts?limit=1000000</code> (table has 50,000 rows)', '<code>GET /posts?limit=1000000</code> (tabloda 50.000 satır var)'),
              broken: bad(T('200 OK: all 50,000 posts', '200 OK: 50.000 postun hepsi'), '18.5 MB · 141 ms'),
              fixed: good('400 ValidationProblem', '117 B · 2 ms'),
            }],
          },

          react: {
            file: 'lib/post-schema.ts',
            lang: 'tsx',
            broken: `
// The client asked for 20 items and trusts it got 20. ||| Client 20 kayıt istedi ve 20 geldiğine güveniyor.
// When the backend ignores \`limit\` (bug, misconfig, new endpoint) ||| Backend \`limit\`'i yok sayarsa (bug, yanlış ayar, yeni endpoint)
// the browser builds and renders every row it receives. ||| tarayıcı gelen her satırı üretir ve çizer.
const data = (await res.json()) as PostList;

return (
  <ul>
    {data.items.map((post) => <PostCard key={post.id} post={post} />)}
  </ul>
);`,
            fixed: `
// The contract says "a page", so a page is bounded. ||| Sözleşme "bir sayfa" diyor, o yüzden sayfa sınırlıdır.
const postListSchema = z.object({
  items: z.array(postSchema).max(LIMITS.pageSizeMax), // 100
});

const parsed = postListSchema.safeParse(await res.json());
if (!parsed.success) return <ErrorState error={parsed.error} />;

return (
  <ul>
    {parsed.data.items.map((post) => <PostCard key={post.id} post={post} />)}
  </ul>
);`,
            derived: [
              { title: T('Normal page: 20 items', 'Normal sayfa: 20 kayıt'), broken: good(T('Renders 20 cards', '20 kart çizildi')), fixed: good(T('Renders 20 cards', '20 kart çizildi')) },
              { title: T('Backend ignored pagination: 10,000 items', 'Backend sayfalamayı yok saydı: 10.000 kayıt'), broken: bad(T('Builds and renders all 10,000 cards on the main thread', '10.000 kartın hepsini ana thread\x27de üretip çiziyor')), fixed: good(T('Handled error state: <code>items: Too big: expected array to have <=100 items</code>', 'Kontrollü hata ekranı: <code>items: Too big: expected array to have <=100 items</code>')) },
            ],
          },
        },
        takeaways: [
          { title: T('Reject or clamp?', 'Reddet mi, sabitle mi?'), text: T('Both are defensible. Rejecting (400) surfaces client bugs; clamping to 100 is friendlier for public APIs. No bound at all is not defensible.', 'İkisi de savunulabilir. Reddetmek (400) client hatalarını ortaya çıkarır; 100\'e sabitlemek public API\'ler için daha dostanedir. Hiç sınır koymamak ise savunulamaz.') },
          { title: T('Same result, both stacks', 'İki stack\'te de aynı sonuç'), text: T('Neither framework bounds query parameters for you. ~18.5 MB per request is a cheap denial-of-service lever.', 'İki framework de query parametrelerini senin yerine sınırlamaz. İstek başına ~18.5 MB, ucuz bir denial-of-service kaldıracıdır.') },
          { title: 'Frontend', text: T('The broken client builds a card for every row it receives, on the main thread, before React even touches the DOM. A schema bound costs one line.', 'Hatalı client gelen her satır için ana thread\'de, React DOM\'a dokunmadan önce bir kart üretir. Şemaya sınır koymak tek satır.') },
        ],
      },

      // ================================================================================== 4
      {
        id: 'size-depth',
        title: T('Payload size & nesting depth', 'Payload boyutu & iç içe derinlik'),
        problem: T(
          'A limit only protects you if it is applied <em>before</em> the work. A 20 MB body should be refused while it is being read, not after it has been parsed. A deeply nested JSON (tiny on the wire) can overflow the call stack of any recursive walker.',
          'Limit, ancak iş yapılmadan <em>önce</em> uygulanırsa korur. 20 MB\'lık body parse edildikten sonra değil, okunurken reddedilmeli. Çok derin iç içe bir JSON (ağda küçücük) recursive gezen her fonksiyonun call stack\'ini taşırabilir.',
        ),
        stacks: {
          nest: {
            file: 'main.ts / fixed/fixed.controller.ts',
            lang: 'typescript',
            broken: `
// Someone hit "413 Payload Too Large" once and raised it globally. ||| Biri bir kez "413 Payload Too Large" aldı ve limiti global olarak yükseltti.
app.use(express.json({ limit: '50mb' }));

// Recursive walk, no depth limit. ||| Recursive gezinme, derinlik sınırı yok.
@Post('categories/count')
countCategories(@Body() tree: CategoryNode) {
  const count = (node: CategoryNode): number =>
    1 + (node.children ?? []).reduce((sum, c) => sum + count(c), 0);
  return { nodes: count(tree) };
}`,
            fixed: `
// Sized for the largest legitimate request, enforced while reading. ||| En büyük meşru isteğe göre boyutlandırılmış, okurken uygulanır.
app.use('/fixed', express.json({ limit: LIMITS.bodyMaxBytes })); // 512kb

// Iterative walk with an explicit stack: depth and node count are ||| Açık bir stack ile iteratif gezinme: derinlik ve düğüm sayısı
// bounded before any expensive work, and nothing can overflow. ||| pahalı işten önce sınırlanır ve hiçbir şey taşamaz.
@Post('categories/count')
countCategories(@Body() tree: unknown) {
  const stack = [{ node: tree, depth: 1 }];
  let nodes = 0;
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > LIMITS.treeMaxDepth) throw new BadRequestException('Too deep');
    if (++nodes > LIMITS.treeMaxNodes) throw new BadRequestException('Too many nodes');
    const children = (node as CategoryNode).children ?? [];
    for (const child of children) stack.push({ node: child, depth: depth + 1 });
  }
  return { nodes };
}`,
            recorded: [
              {
                title: T('20 MB JSON body', '20 MB JSON body'),
                broken: bad(T('201 Created: read, parsed and stored', '201 Created: okundu, parse edildi ve kaydedildi'), undefined, true),
                fixed: good(T('413 Payload Too Large: refused while reading', '413 Payload Too Large: okurken reddedildi'), undefined, true),
              },
              {
                title: T('Category tree nested 10,000 levels deep (150 KB)', '10.000 seviye iç içe kategori ağacı (150 KB)'),
                broken: crash('500 Internal Server Error: <code>RangeError: Maximum call stack size exceeded</code>'),
                fixed: good('400: <code>Category tree deeper than 32 levels</code>'),
              },
            ],
          },

          dotnet: {
            file: 'Broken/BrokenEndpoints.cs / Fixed/FixedEndpoints.cs',
            lang: 'csharp',
            broken: `
var group = app.MapGroup("/broken")
    .WithMetadata(new RequestSizeLimitAttribute(50 * 1024 * 1024));

// Recursive walk with no depth limit of its own. ||| Kendi derinlik sınırı olmayan recursive gezinme.
group.MapPost("/categories/count", (CategoryNode tree) =>
{
    static int Count(CategoryNode n) => 1 + (n.Children ?? []).Sum(Count);
    return Results.Ok(new { nodes = Count(tree) });
});`,
            fixed: `
var group = app.MapGroup("/fixed")
    .WithMetadata(new RequestSizeLimitAttribute(Limits.BodyMaxBytes)); // 512 KB

// Iterative, bounded. In .NET this matters even more: a ||| İteratif ve sınırlı. .NET'te bu daha da önemli:
// StackOverflowException cannot be caught and kills the process. ||| StackOverflowException yakalanamaz ve süreci öldürür.
group.MapPost("/categories/count", (JsonElement tree) =>
{
    var stack = new Stack<(JsonElement Node, int Depth)>();
    stack.Push((tree, 1));
    var nodes = 0;
    while (stack.Count > 0)
    {
        var (node, depth) = stack.Pop();
        if (depth > Limits.TreeMaxDepth) return Problem("Too deep");
        if (++nodes > Limits.TreeMaxNodes) return Problem("Too many nodes");
        if (node.TryGetProperty("children", out var children))
            foreach (var child in children.EnumerateArray())
                stack.Push((child, depth + 1));
    }
    return Results.Ok(new { nodes });
});`,
            recorded: [
              {
                title: T('20 MB JSON body', '20 MB JSON body'),
                broken: bad(T('200 OK: read, parsed and stored', '200 OK: okundu, parse edildi ve kaydedildi'), '236 ms'),
                fixed: good('413 Payload Too Large', '3 ms'),
              },
              {
                title: T('Category tree nested 10,000 levels deep (150 KB)', '10.000 seviye iç içe kategori ağacı (150 KB)'),
                broken: good(T('400: rejected by System.Text.Json (default <code>MaxDepth = 64</code>) before the handler ran', '400: handler çalışmadan System.Text.Json reddetti (varsayılan <code>MaxDepth = 64</code>)')),
                fixed: good('400 Bad Request'),
              },
            ],
          },

          react: {
            file: 'components/CategoryTree.tsx',
            lang: 'tsx',
            broken: `
// Recursive component: one stack frame (or more) per level. ||| Recursive component: her seviye için bir (veya daha fazla) stack frame.
// A tree that is "only" deep, not big, blows the stack. ||| Büyük değil "sadece" derin bir ağaç stack'i patlatır.
function CategoryTree({ node }: { node: CategoryNode }) {
  return (
    <ul>
      {(node.children ?? []).map((child, i) => (
        <li key={i}><CategoryTree node={child} /></li>
      ))}
    </ul>
  );
}

// Form input sent as-is; the server will sort it out (hopefully). ||| Form girdisi olduğu gibi gönderiliyor; sunucu halleder (umarız).
await api.post('/posts', { ...form, tags: form.tags });`,
            fixed: `
// Check the shape iteratively before rendering anything. ||| Bir şey çizmeden önce yapıyı iteratif olarak kontrol et.
function assertTreeBounds(root: unknown, maxDepth = 32) {
  const stack = [{ node: root, depth: 1 }];
  while (stack.length) {
    const { node, depth } = stack.pop()!;
    if (depth > maxDepth) throw new Error('Category tree too deep');
    for (const child of (node as CategoryNode).children ?? [])
      stack.push({ node: child, depth: depth + 1 });
  }
}

// Same limits as the backend: the user gets the error while typing, ||| Backend ile aynı limitler: kullanıcı hatayı göndermeden önce,
// not after submitting. (UX only; the server still enforces it.) ||| yazarken görür. (Sadece UX; sunucu yine kontrol eder.)
const formSchema = z.object({
  title: z.string().min(1).max(LIMITS.titleMaxLength),
  tags: z.array(z.string().min(1).max(30)).max(LIMITS.tagsMax),
});`,
            derived: [
              { title: T('Category tree nested 100,000 levels deep', '100.000 seviye iç içe kategori ağacı'), broken: crash(T('Render throws, the page goes blank: <code>RangeError: Maximum call stack size exceeded</code>', 'Render patlıyor, sayfa beyaz kalıyor: <code>RangeError: Maximum call stack size exceeded</code>')), fixed: good(T('Handled error state: <code>Category tree too deep (> 32 levels)</code>', 'Kontrollü hata ekranı: <code>Category tree too deep (> 32 levels)</code>')) },
              { title: T('Form with 5,000 tags', '5.000 tag içeren form'), broken: bad(T('Submitted to the API as-is', 'API\x27ye olduğu gibi gönderildi'), T('47.8 KB request body', '47.8 KB istek gövdesi')), fixed: good(T('Inline form error, nothing sent: <code>tags: Too big: expected array to have <=10 items</code>', 'Formda hata, hiçbir şey gönderilmedi: <code>tags: Too big: expected array to have <=10 items</code>')) },
            ],
          },
        },
        takeaways: [
          { title: T('Defaults differ', 'Varsayılanlar farklı'), text: T('.NET ships safe-ish defaults: Kestrel caps bodies at ~30 MB and System.Text.Json at depth 64. Express defaults to 100 KB, but nothing bounds depth: the recursion is yours.', '.NET görece güvenli varsayılanlarla gelir: Kestrel body\'yi ~30 MB, System.Text.Json derinliği 64 ile sınırlar. Express varsayılanı 100 KB, ama derinliği hiçbir şey sınırlamaz: recursion senin sorumluluğunda.') },
          { title: T('Failure mode differs', 'Hata biçimi farklı'), text: T('Node turns a stack overflow into a catchable <code>RangeError</code> → 500. In .NET a <code>StackOverflowException</code> terminates the whole process, taking every in-flight request with it.', 'Node stack taşmasını yakalanabilir bir <code>RangeError</code>\'a çevirir → 500. .NET\'te <code>StackOverflowException</code> bütün süreci sonlandırır, o an işlenen bütün istekler de gider.') },
          { title: T('Small ≠ safe', 'Küçük ≠ güvenli'), text: T('The deep payload is 150 KB, under every size limit. Size limits and depth limits protect against different attacks; you need both.', 'Derin payload 150 KB, bütün boyut limitlerinin altında. Boyut ve derinlik limitleri farklı saldırılara karşı korur; ikisi de gerekir.') },
        ],
      },

      // ================================================================================== 5
      {
        id: 'external',
        title: T('Bounded reads from third parties', '3. partilerden sınırlı okuma'),
        problem: T(
          'Fetching a page preview, a <code>robots.txt</code> or a webhook payload means trusting a server you don\'t control. <code>(await res.text()).slice(0, 64 KB)</code> <em>looks</em> bounded, but the whole body is downloaded and held in memory first.',
          'Sayfa önizlemesi, <code>robots.txt</code> ya da webhook payload\'ı çekmek, kontrol etmediğin bir sunucuya güvenmek demektir. <code>(await res.text()).slice(0, 64 KB)</code> sınırlı <em>görünür</em>, ama önce bütün body indirilir ve belleğe alınır.',
        ),
        stacks: {
          nest: {
            file: 'broken/broken.controller.ts / fixed/fixed.controller.ts',
            lang: 'typescript',
            broken: `
@Get('preview')
async preview(@Query('url') url: string) {
  const response = await fetch(url);
  // The cost is already paid by the time slice() runs. ||| slice() çalıştığında bedel zaten ödenmiştir.
  const text = (await response.text()).slice(0, 64 * 1024);
  return { preview: text };
}`,
            fixed: `
@Get('preview')
async preview(@Query('url') url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  return { preview: await readLimited(response, LIMITS.upstreamMaxBytes) };
}

async function readLimited(response: Response, maxBytes: number) {
  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {                       // infinite loop, two explicit exits ||| sonsuz döngü, iki açık çıkış
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    bytes += value.byteLength;
    if (bytes >= maxBytes) {
      await reader.cancel();       // stop downloading the rest ||| geri kalanını indirmeyi durdur
      break;
    }
  }
  // Trim by bytes, not characters, then decode once. ||| Karaktere göre değil byte'a göre kes, sonra bir kez decode et.
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, maxBytes));
}`,
            recorded: [{
              title: T('Upstream answers with 100 MB; we need 64 KB', 'Upstream 100 MB dönüyor; bize 64 KB lazım'),
              broken: bad(T('200 OK, 64 KB preview', '200 OK, 64 KB önizleme'), 'RSS 166 → 474 MB (+308 MB)'),
              fixed: good(T('200 OK, 64 KB preview', '200 OK, 64 KB önizleme'), 'RSS 238 → 239 MB (+1 MB)'),
            }],
          },

          dotnet: {
            file: 'Broken/BrokenEndpoints.cs / Fixed/FixedEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapGet("/preview", async (string url, IHttpClientFactory factory) =>
{
    var http = factory.CreateClient();
    // Buffers the entire body (HttpClient allows up to 2 GB by default). ||| Bütün body'yi belleğe alır (HttpClient varsayılan olarak 2 GB'a kadar izin verir).
    var text = await http.GetStringAsync(url);
    return Results.Ok(new { preview = text[..Math.Min(text.Length, 64 * 1024)] });
});`,
            fixed: `
group.MapGet("/preview", async (string url, IHttpClientFactory factory, CancellationToken ct) =>
{
    var http = factory.CreateClient();
    http.Timeout = TimeSpan.FromSeconds(5);

    using var response = await http.GetAsync(url,
        HttpCompletionOption.ResponseHeadersRead, ct); // don't buffer the body ||| body'yi belleğe alma
    await using var stream = await response.Content.ReadAsStreamAsync(ct);

    var buffer = new byte[Limits.UpstreamMaxBytes];
    var read = 0;
    while (read < buffer.Length)
    {
        var n = await stream.ReadAsync(buffer.AsMemory(read), ct);
        if (n == 0) break;
        read += n;
    }
    // Disposing the response closes the connection: the rest never arrives. ||| Response dispose edilince bağlantı kapanır: kalanı hiç gelmez.
    return Results.Ok(new { preview = Encoding.UTF8.GetString(buffer, 0, read) });
});`,
            recorded: [{
              title: T('Upstream answers with 100 MB; we need 64 KB', 'Upstream 100 MB dönüyor; bize 64 KB lazım'),
              broken: bad(T('200 OK, 64 KB preview', '200 OK, 64 KB önizleme'), T('RSS 200 → 604 MB (+404 MB) · 457 MB allocated', 'RSS 200 → 604 MB (+404 MB) · 457 MB bellek ayrıldı')),
              fixed: good(T('200 OK, 64 KB preview', '200 OK, 64 KB önizleme'), T('RSS +0 MB · 0 MB allocated', 'RSS +0 MB · 0 MB bellek ayrıldı')),
            }],
          },

          react: {
            file: 'app/api/preview/route.ts (Next.js)',
            lang: 'tsx',
            broken: `
// Next.js route handler: same mistake, same cost, on your ||| Next.js route handler: aynı hata, aynı bedel, bu sefer API yerine
// frontend server instead of your API. ||| frontend sunucunda.
export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get('url')!;
  const response = await fetch(url);
  const text = (await response.text()).slice(0, 64 * 1024);
  return Response.json({ preview: text });
}`,
            fixed: `
export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get('url')!;
  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });

  const reader = response.body!.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (bytes < LIMITS.upstreamMaxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    bytes += value.byteLength;
  }
  await reader.cancel(); // stop pulling from upstream ||| upstream'den çekmeyi durdur

  const preview = new TextDecoder().decode(concat(chunks).subarray(0, LIMITS.upstreamMaxBytes));
  return Response.json({ preview });
}`,
            derived: [
              { title: T('Upstream answers with 10 KB', 'Upstream 10 KB dönüyor'), broken: good(T('10 KB preview', '10 KB önizleme'), T('downloaded 10 KB', '10 KB indirildi')), fixed: good(T('10 KB preview', '10 KB önizleme'), T('downloaded 10 KB', '10 KB indirildi')) },
              { title: T('Upstream answers with 64 MB; we need 64 KB', 'Upstream 64 MB dönüyor; bize 64 KB lazım'), broken: bad(T('64 KB preview', '64 KB önizleme'), T('downloaded all 64 MB first', 'önce 64 MB\x27ın tamamı indirildi')), fixed: good(T('64 KB preview', '64 KB önizleme'), T('downloaded ~128 KB, then cancelled', '~128 KB indirildi, sonra iptal edildi')) },
            ],
          },
        },
        takeaways: [
          { title: T('Limit while reading', 'Okurken sınırla'), text: T('The preview is identical in both versions. The difference is what it cost: hundreds of MB vs. one chunk. Only a streaming read with cancel is a real limit.', 'Önizleme iki sürümde de aynı. Fark bedelinde: yüzlerce MB\'a karşı tek bir parça. Gerçek limit, sadece iptal edilebilen akışlı okumadır.') },
          { title: T('.NET specifics', '.NET\'e özel'), text: T('<code>GetStringAsync</code> / <code>ReadAsStringAsync</code> buffer everything. Use <code>HttpCompletionOption.ResponseHeadersRead</code> and read the stream yourself. A UTF-16 string doubles the memory of an ASCII body.', '<code>GetStringAsync</code> / <code>ReadAsStringAsync</code> her şeyi belleğe alır. <code>HttpCompletionOption.ResponseHeadersRead</code> kullan ve stream\'i kendin oku. UTF-16 string, ASCII bir body\'nin belleğini ikiye katlar.') },
          { title: T('Also bound', 'Bunları da sınırla'), text: T('Time (<code>AbortSignal.timeout</code> / <code>HttpClient.Timeout</code>) and destination: a user-supplied URL needs an allowlist to avoid SSRF.', 'Süre (<code>AbortSignal.timeout</code> / <code>HttpClient.Timeout</code>) ve hedef: kullanıcının verdiği URL, SSRF\'e karşı bir allowlist gerektirir.') },
        ],
      },
    ],
  });
})();
