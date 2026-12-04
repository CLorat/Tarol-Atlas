using static Tarol.Atlas.Language.Tests.Support;

namespace Tarol.Atlas.Language.Tests;

/// <summary>Every construct of the DSL, read into the node tree (docs/language/reference.md).</summary>
public sealed class DslTests
{
    [Fact]
    public void Title_And_Diagram() =>
        Dump(ParseClean("title \"Shop\"\ndiagram { direction down; spacing wide; detail full }"))
            .ShouldBe("""{diagram:{detail:"full",direction:"down",spacing:"wide"},title:"Shop"}""");

    [Fact]
    public void Zone_With_Header_Properties_And_Nested_Zone() =>
        Dump(ParseClean("""
            zone dc "Datacenter" {
              trust medium
              cidrs 10.0.0.0/16, 10.1.0.0/16
              cidrs 10.2.0.0/16
              microsegmented
              meta { rack C10; power { feed A } }
              zone dmz DMZ { vlan 110; layout { after db; column first; collapsed } }
            }
            """))
            .ShouldBe("""{zones:[{cidrs:["10.0.0.0/16","10.1.0.0/16","10.2.0.0/16"],id:"dc",meta:{power:{feed:"A"},rack:"C10"},microsegmented:"true",name:"Datacenter",trust:"medium",zones:[{id:"dmz",layout:{after:["db"],collapsed:"true",column:"first"},name:"DMZ",vlan:"110"}]}]}""");

    [Fact]
    public void Element_With_Children_Interfaces_And_Inline_Connections() =>
        Dump(ParseClean("""
            element k8s "Kubernetes" {
              kind cluster
              runs-on vcenter
              ip 10.0.0.1, 10.0.0.2
              interface api { port 6443; app https; exposure internal }
              element shop Shop {
                -> db:pg { type sync; encrypted; auth password; data orders, pii }
                -> cache
              }
            }
            """))
            .ShouldBe("""{elements:[{children:[{connections:[{auth:"password",data:["orders","pii"],encrypted:"true",to:"db:pg",type:"sync"},{to:"cache"}],id:"shop",name:"Shop"}],id:"k8s",interfaces:[{app:"https",exposure:"internal",id:"api",port:["6443"]}],ip:["10.0.0.1","10.0.0.2"],kind:"cluster",name:"Kubernetes",parent:"vcenter"}]}""");

    [Fact]
    public void Element_Cia_Links_Meta_And_Multi_Word_Keys() =>
        Dump(ParseClean("""
            element erp ERP {
              cia { c high; i high; a medium }
              cia-reason "invoices"
              links { repo https://git/erp; runbook "https://wiki/erp" }
              inventory GLPI-1, GLPI-2
            }
            """))
            .ShouldBe("""{elements:[{cia:{a:"medium",c:"high",i:"high"},ciaReason:"invoices",id:"erp",inventory:["GLPI-1","GLPI-2"],links:{repo:"https://git/erp",runbook:"https://wiki/erp"},name:"ERP"}]}""");

    [Fact]
    public void Top_Level_Connection() =>
        Dump(ParseClean("office -> erp:https { encrypted no; description \"ERP client\" }"))
            .ShouldBe("""{connections:[{description:"ERP client",encrypted:"false",from:"office",to:"erp:https"}]}""");

    [Fact]
    public void Firewall_Rule() =>
        Dump(ParseClean("rule c-120 { device fw-core; from order-worker, tms-app; to sftp-gw; ports 22, 8443-8444; action deny }"))
            .ShouldBe("""{firewall:[{action:"deny",device:"fw-core",from:["order-worker","tms-app"],id:"c-120",ports:["22","8443-8444"],to:["sftp-gw"]}]}""");

    [Fact]
    public void Policy_Deny_And_Require_Encryption() =>
        Dump(ParseClean("""
            policy p1 { deny { from internet; to db; ports 5432 } }
            policy p2 { severity warning; require-encryption { from internet, partner; to any } }
            """))
            .ShouldBe("""{policies:[{deny:{from:["internet"],ports:["5432"],to:["db"]},id:"p1"},{id:"p2",requireEncryption:{from:["internet","partner"],to:["any"]},severity:"warning"}]}""");

    [Fact]
    public void Aspect_With_Selectors_And_Interface() =>
        Dump(ParseClean("""
            aspect monitoring "Monitoring" {
              target prometheus
              direction in
              interface { port 9100; app http }
              members { kinds host, vm; runs-on k8s; exclude legacy }
              expect { zones app }
            }
            """))
            .ShouldBe("""{aspects:[{direction:"in",expect:{zones:["app"]},id:"monitoring",interface:{app:"http",port:["9100"]},members:{exclude:["legacy"],kinds:["host","vm"],runsOn:["k8s"]},name:"Monitoring",target:"prometheus"}]}""");

    [Fact]
    public void System_And_Process() =>
        Dump(ParseClean("""
            system webshop Webshop { owner shop; criticality high; cia { a high } }
            process order-to-cash "Order to cash" { systems webshop, erp; rto 4h; rpo 15m }
            """))
            .ShouldBe("""{processes:[{id:"order-to-cash",name:"Order to cash",rpo:"15m",rto:"4h",systems:["webshop","erp"]}],systems:[{cia:{a:"high"},criticality:"high",id:"webshop",name:"Webshop",owner:"shop"}]}""");

    [Fact]
    public void Risk_With_Covers() =>
        Dump(ParseClean("""
            risk R-1 "Telnet" {
              covers { code unencrypted-crossing, cia-no-auth; from scanners; to wms }
              covers { code cia-zone; refs proxy }
              status accepted
              accepted-on 2026-09-01
              until 2027-03-31
            }
            """))
            .ShouldBe("""{risks:[{acceptedOn:"2026-09-01",covers:[{code:["unencrypted-crossing","cia-no-auth"],from:"scanners",to:"wms"},{code:["cia-zone"],refs:["proxy"]}],id:"R-1",status:"accepted",title:"Telnet",until:"2027-03-31"}]}""");

    [Fact]
    public void Access_Baselines_Profiles_Roles_And_Vpns() =>
        Dump(ParseClean("""
            baseline high mfa, no-local-admin
            baseline normal edr
            profile laptop "Laptops" { kind laptop; zone office; count 120; shared no; managed-by intune; inventory { type Laptop } }
            role admins "Admins" {
              group GG-Admins
              privileged
              profiles laptop
              access bastion:ssh
              access grafana { app https; auth sso }
            }
            vpn ra "Remote access" {
              type remote-access
              auth mfa, cert
              pool laptop { cidr 10.30.0.0/24; zone vpn-office }
              site fw-partner { zones partner; networks 172.16.50.0/24 }
            }
            """))
            .ShouldBe("""{baselines:{high:["mfa","no-local-admin"],normal:["edr"]},profiles:[{count:"120",id:"laptop",inventory:{type:"Laptop"},kind:"laptop",managedBy:"intune",name:"Laptops",shared:"false",zone:"office"}],roles:[{access:[{to:"bastion:ssh"},{app:"https",auth:"sso",to:"grafana"}],group:"GG-Admins",id:"admins",name:"Admins",privileged:"true",profiles:["laptop"]}],vpns:[{auth:["mfa","cert"],id:"ra",name:"Remote access",pools:[{cidr:"10.30.0.0/24",profile:"laptop",zone:"vpn-office"}],sites:[{gateway:"fw-partner",networks:["172.16.50.0/24"],zones:["partner"]}],type:"remote-access"}]}""");

    [Fact]
    public void Doc_Comment_Becomes_Description() =>
        Dump(ParseClean("/// The edge proxy.\n/// Terminates TLS.\nelement proxy { kind proxy }"))
            .ShouldBe("""{elements:[{description:"The edge proxy.\nTerminates TLS.",id:"proxy",kind:"proxy"}]}""");

    [Fact]
    public void Strings_Escapes_Semicolons_And_Comma_Continuation()
    {
        var root = ParseClean("element a \"say \\\"hi\\\"\\n\" { tags x,\n  y, // the second\n  z; owner o }");
        Dump(root).ShouldBe("""{elements:[{id:"a",name:"say \"hi\"\n",owner:"o",tags:["x","y","z"]}]}""");
    }

    [Fact]
    public void Comments_Are_Kept_On_The_Statement()
    {
        var root = ParseClean("// first\nzone a { trust low } // after\n\n// set off\n\nzone b\n// at the end\n");
        var zones = root.Items("zones");
        zones[0].Comments.ShouldBe(["first"]);
        zones[0].TrailingComment.ShouldBe("after");
        zones[1].Comments.ShouldBe(["set off", Comment.Blank]);
        zones[1].BlankBefore.ShouldBeTrue();
        root.EndComments.ShouldBe(["at the end"]);
    }

    [Fact]
    public void Arrow_Inside_A_Word_Is_Part_Of_The_Word() =>
        Dump(ParseClean("element a { description x->y }")).ShouldBe("""{elements:[{description:"x->y",id:"a"}]}""");

    [Fact]
    public void Positions_Are_One_Based_Line_And_Column()
    {
        var root = ParseClean("\n  zone dmz { trust low }", "zones/net.atlas");
        var zone = root.Items("zones")[0];
        zone.Text("id")!.Span.ShouldBe(new SourceSpan("zones/net.atlas", 2, 8));
        zone.Text("trust")!.Span.ToString().ShouldBe("zones/net.atlas:2:20");
    }
}
