using Sigeo.Application.Comum;

namespace Sigeo.Tests;

public class AcessoPrivadoTests
{
    [Theory]
    [InlineData(null, null)]
    [InlineData("", null)]
    [InlineData("/x", null)]                 // curto demais
    [InlineData("/x/../admin", null)]
    [InlineData("x/pl-7f3a9c2e/", "/x/pl-7f3a9c2e")]
    [InlineData("/x/pl-7f3a9c2e", "/x/pl-7f3a9c2e")]
    public void Normaliza_caminho(string? entrada, string? esperado) =>
        Assert.Equal(esperado, AcessoPrivado.NormalizarCaminho(entrada));

    [Fact]
    public void So_libera_email_da_lista_sem_diferenciar_maiusculas()
    {
        var lista = AcessoPrivado.Emails("welliton@x.com.br; outro@y.com");
        Assert.True(AcessoPrivado.Liberado("Welliton@X.com.br", lista));
        Assert.False(AcessoPrivado.Liberado("intruso@x.com.br", lista));
        Assert.False(AcessoPrivado.Liberado(null, lista));
    }

    [Fact]
    public void Lista_vazia_nao_libera_ninguem() =>
        Assert.False(AcessoPrivado.Liberado("welliton@x.com.br", AcessoPrivado.Emails("")));

    [Theory]
    [InlineData("", "index.html")]
    [InlineData("/", "index.html")]
    [InlineData("/_framework/dotnet.native.wasm", "_framework/dotnet.native.wasm")]
    [InlineData("/css/app.css", "css/app.css")]
    [InlineData("/../appsettings.json", null)]
    [InlineData("/_framework/../../segredo", null)]
    [InlineData("/.env", null)]
    [InlineData("/a//b", null)]
    [InlineData("/c:/windows", null)]
    [InlineData("/a\\b", null)]
    [InlineData("/x%2e%2e", null)]
    public void Arquivo_seguro(string resto, string? esperado) =>
        Assert.Equal(esperado, AcessoPrivado.Arquivo(resto));
}

public class AcessoPrivadoDadosTests
{
    [Theory]
    [InlineData("/obras/nest-cancelli/obra.json", "obras/nest-cancelli/obra.json")]
    [InlineData("/", null)]
    [InlineData("/obras/../segredo", null)]
    [InlineData("/obras/Ç.json", null)]
    public void Nome_de_dado(string resto, string? esperado) => Assert.Equal(esperado, AcessoPrivado.NomeDado(resto));

    [Theory]
    [InlineData("", "")]
    [InlineData("obras/", "obras/")]
    [InlineData("obras/x", "obras/x/")]
    [InlineData("../", null)]
    public void Prefixo(string p, string? esperado) => Assert.Equal(esperado, AcessoPrivado.PrefixoDado(p));

    [Fact]
    public void Versoes_sao_imutaveis()
    {
        Assert.True(AcessoPrivado.Imutavel("obras/x/versoes/v001/manifesto.json"));
        Assert.False(AcessoPrivado.Imutavel("obras/x/obra.json"));
    }

    [Theory]
    [InlineData(null, ModoLinkDiretoria.Link)]
    [InlineData("", ModoLinkDiretoria.Link)]
    [InlineData("link", ModoLinkDiretoria.Link)]
    [InlineData("LOGIN", ModoLinkDiretoria.Login)]
    [InlineData("off", ModoLinkDiretoria.Desligado)]
    public void Modo_do_link_da_diretoria(string? valor, ModoLinkDiretoria esperado) =>
        Assert.Equal(esperado, AcessoPrivado.ModoDiretoria(valor));

    [Fact]
    public void Link_da_diretoria_aceita_so_token_de_32_hexadecimais()
    {
        const string t = "0123456789abcdef0123456789abcdef";
        Assert.Equal(new PublicacaoDiretoria(t, false), AcessoPrivado.LerPublicacao("/" + t));
        Assert.Equal(new PublicacaoDiretoria(t, true), AcessoPrivado.LerPublicacao("/" + t + "/dados.json"));
        Assert.Equal("publicacoes/" + t + ".json", AcessoPrivado.LerPublicacao("/" + t)!.Arquivo);
        Assert.Null(AcessoPrivado.LerPublicacao(""));
        Assert.Null(AcessoPrivado.LerPublicacao("/" + t.ToUpperInvariant()));
        Assert.Null(AcessoPrivado.LerPublicacao("/" + t[..31]));
        Assert.Null(AcessoPrivado.LerPublicacao("/" + t + "/../index.html"));
        Assert.Null(AcessoPrivado.LerPublicacao("/" + t + "/outro.json"));
        Assert.Null(AcessoPrivado.LerPublicacao("/../" + t));
    }
}
