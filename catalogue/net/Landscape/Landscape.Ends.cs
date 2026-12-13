using Tarol.Options;
using Tarol.StronglyTypedId;

namespace Landscape;

/// <summary>
/// The rules the model leaves to code (D-63): the id a component or a device stands under as an end of a link or as the
/// holder of an interface. The model can't turn a reference into its id, and has no reference to one of two aggregates
/// (upstream suggestion Tarol-Language 15), so a link's key and an interface's unique name read the end's id from here.
/// </summary>
public static partial class LandscapeRules
{
    /// <summary>A component's end: its own id.</summary>
    /// <param name="c">The component.</param>
    /// <returns>Its id.</returns>
    public static partial Guid ComponentEnd(Id<Component> c) => c.Value;

    /// <summary>A device's end: its own id.</summary>
    /// <param name="d">The device.</param>
    /// <returns>Its id.</returns>
    public static partial Guid DeviceEnd(Id<Device> d) => d.Value;

    /// <summary>The end given, a component's or a device's; none of both is the empty id, which AddLink refuses.</summary>
    /// <param name="c">The component, if the end is one.</param>
    /// <param name="d">The device, if the end is one.</param>
    /// <returns>The end's id.</returns>
    public static partial Guid EndOf(Option<Id<Component>> c, Option<Id<Device>> d)
        => c.TryGetValue(out Id<Component> component) ? component.Value : d.TryGetValue(out Id<Device> device) ? device.Value : Guid.Empty;
}
